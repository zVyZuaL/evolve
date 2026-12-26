import { and, asc, eq, gte, isNotNull, isNull, lt, lte, ne, notInArray, or, sql } from "drizzle-orm";
import { goals, milestones, projects, tasks } from "../db/schema";
import type { Ctx } from "../context";
import { addDays, dayIn, startOfDayUtc, startOfWeek, type DateStr } from "@/lib/dates";
import { priorityOrder, taskColumns, type TaskWithProject } from "./tasks";
import { listHabitsForDay, weeklyHabitRate } from "./habits";
import { listProjectsWithProgress } from "./projects";
import { listActiveGoals } from "./goals";
import { listEventsBetween } from "./events";
import { listNotes } from "./notes";

export type Deadline = {
  type: "task" | "project" | "goal" | "milestone";
  id: string;
  title: string;
  date: DateStr;
  overdue: boolean;
  priority?: string;
  projectName?: string | null;
};

const taskSelect = { ...taskColumns, projectName: projects.name, projectColor: projects.color };

/**
 * Agrège tout ce que le Dashboard affiche, en une seule fonction réutilisable
 * (interface, API v1 et, plus tard, assistant IA).
 */
export async function getDashboard(ctx: Ctx, opts: { weekStartsOn?: number; now?: Date } = {}) {
  const now = opts.now ?? new Date();
  const today = dayIn(ctx.tz, now);
  const weekStart = startOfWeek(today, opts.weekStartsOn ?? 1);
  const open = and(eq(tasks.userId, ctx.userId), isNull(tasks.deletedAt), notInArray(tasks.status, ["done", "cancelled"]));

  const focus: TaskWithProject[] = await ctx.db
    .select(taskSelect)
    .from(tasks)
    .leftJoin(projects, eq(projects.id, tasks.projectId))
    .where(and(eq(tasks.userId, ctx.userId), isNull(tasks.deletedAt), eq(tasks.focusDate, today)))
    .orderBy(asc(tasks.focusRank));

  // Tâches du jour : planifiées ou dues aujourd'hui (ou avant), hors priorités
  const todayTasks: TaskWithProject[] = await ctx.db
    .select(taskSelect)
    .from(tasks)
    .leftJoin(projects, eq(projects.id, tasks.projectId))
    .where(
      and(
        open,
        or(isNull(tasks.focusDate), ne(tasks.focusDate, today)),
        or(lte(tasks.scheduledDate, today), lte(tasks.dueDate, today)),
      ),
    )
    .orderBy(priorityOrder, sql`${tasks.dueDate} asc nulls last`);

  // Tâches terminées aujourd'hui (pour garder une trace visible et pouvoir annuler)
  const doneToday: TaskWithProject[] = await ctx.db
    .select(taskSelect)
    .from(tasks)
    .leftJoin(projects, eq(projects.id, tasks.projectId))
    .where(
      and(
        eq(tasks.userId, ctx.userId),
        isNull(tasks.deletedAt),
        eq(tasks.status, "done"),
        gte(tasks.completedAt, startOfDayUtc(today, ctx.tz)),
      ),
    )
    .orderBy(asc(tasks.completedAt));

  // Suggestions de priorités : tâches ouvertes les plus importantes, non encore épinglées
  const suggestions: TaskWithProject[] =
    focus.length < 3
      ? await ctx.db
          .select(taskSelect)
          .from(tasks)
          .leftJoin(projects, eq(projects.id, tasks.projectId))
          .where(and(open, or(isNull(tasks.focusDate), ne(tasks.focusDate, today))))
          .orderBy(priorityOrder, sql`${tasks.dueDate} asc nulls last`)
          .limit(5)
      : [];

  const dayStart = startOfDayUtc(today, ctx.tz);
  const [events, habits, projectList, goalList, quickNotes, habitRate] = await Promise.all([
    listEventsBetween(ctx, now, startOfDayUtc(addDays(today, 7), ctx.tz)),
    listHabitsForDay(ctx, today, opts.weekStartsOn ?? 1),
    listProjectsWithProgress(ctx, { today }),
    listActiveGoals(ctx),
    listNotes(ctx, { kind: "quick", limit: 20 }),
    weeklyHabitRate(ctx, today, opts.weekStartsOn ?? 1),
  ]);
  const todayEvents = await listEventsBetween(ctx, dayStart, startOfDayUtc(addDays(today, 1), ctx.tz));

  /* Échéances : en retard + 14 prochains jours */
  const horizon = addDays(today, 14);
  const taskDeadlines = await ctx.db
    .select({ id: tasks.id, title: tasks.title, date: tasks.dueDate, priority: tasks.priority, projectName: projects.name })
    .from(tasks)
    .leftJoin(projects, eq(projects.id, tasks.projectId))
    .where(and(open, isNotNull(tasks.dueDate), lte(tasks.dueDate, horizon)))
    .orderBy(asc(tasks.dueDate), priorityOrder)
    .limit(20);
  const projectDeadlines = await ctx.db
    .select({ id: projects.id, title: projects.name, date: projects.dueDate, priority: projects.priority })
    .from(projects)
    .where(and(eq(projects.userId, ctx.userId), isNull(projects.deletedAt), ne(projects.status, "done"), isNotNull(projects.dueDate), lte(projects.dueDate, addDays(today, 30))));
  const goalDeadlines = await ctx.db
    .select({ id: goals.id, title: goals.title, date: goals.dueDate })
    .from(goals)
    .where(and(eq(goals.userId, ctx.userId), isNull(goals.deletedAt), eq(goals.status, "active"), isNotNull(goals.dueDate), lte(goals.dueDate, addDays(today, 30))));

  const milestoneDeadlines = await ctx.db
    .select({ id: milestones.id, title: milestones.title, date: milestones.dueDate, projectName: projects.name })
    .from(milestones)
    .innerJoin(projects, and(eq(projects.id, milestones.projectId), isNull(projects.deletedAt), ne(projects.status, "done")))
    .where(and(eq(milestones.userId, ctx.userId), isNull(milestones.deletedAt), eq(milestones.done, false), lte(milestones.dueDate, horizon)));

  const deadlines: Deadline[] = [
    ...taskDeadlines.map((t) => ({ type: "task" as const, ...t, date: t.date!, overdue: t.date! < today })),
    ...projectDeadlines.map((p) => ({ type: "project" as const, ...p, date: p.date!, overdue: p.date! < today })),
    ...milestoneDeadlines.map((m) => ({ type: "milestone" as const, ...m, overdue: m.date < today })),
    ...goalDeadlines.map((g) => ({ type: "goal" as const, ...g, date: g.date!, overdue: g.date! < today })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  /* Productivité de la semaine */
  const weekStartUtc = startOfDayUtc(weekStart, ctx.tz);
  const weekEnd = addDays(weekStart, 7);
  const completedThisWeek = await ctx.db
    .select({ completedAt: tasks.completedAt, estimate: tasks.estimateMinutes })
    .from(tasks)
    .where(and(eq(tasks.userId, ctx.userId), isNull(tasks.deletedAt), eq(tasks.status, "done"), gte(tasks.completedAt, weekStartUtc), lt(tasks.completedAt, startOfDayUtc(weekEnd, ctx.tz))));
  const [{ plannedOpen }] = await ctx.db
    .select({ plannedOpen: sql<number>`count(*)`.mapWith(Number) })
    .from(tasks)
    .where(
      and(
        open,
        or(
          and(gte(tasks.dueDate, weekStart), lt(tasks.dueDate, weekEnd)),
          and(gte(tasks.scheduledDate, weekStart), lt(tasks.scheduledDate, weekEnd)),
          lt(tasks.dueDate, weekStart),
        ),
      ),
    );
  const perDay = Array.from({ length: 7 }, (_, i) => ({ day: addDays(weekStart, i), count: 0 }));
  let minutes = 0;
  for (const t of completedThisWeek) {
    const d = dayIn(ctx.tz, t.completedAt!);
    const slot = perDay.find((p) => p.day === d);
    if (slot) slot.count++;
    minutes += t.estimate ?? 0;
  }
  const done = completedThisWeek.length;
  const taskRate = done + plannedOpen ? done / (done + plannedOpen) : null;
  const parts = [taskRate, habitRate.rate].filter((x): x is number => x !== null);
  const score = parts.length ? Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100) : null;

  return {
    today,
    focus,
    suggestions,
    todayTasks,
    doneToday,
    todayEvents,
    upcomingEvents: events.slice(0, 6),
    habits,
    projects: projectList,
    goals: goalList,
    quickNotes,
    deadlines,
    productivity: {
      score,
      tasksDone: done,
      tasksPlannedOpen: plannedOpen,
      taskRate,
      habitRate: habitRate.rate,
      habitsDone: habitRate.done,
      habitsExpected: habitRate.expected,
      minutes,
      perDay,
    },
  };
}

export type DashboardData = Awaited<ReturnType<typeof getDashboard>>;
