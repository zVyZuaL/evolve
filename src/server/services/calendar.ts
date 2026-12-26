import { and, eq, gte, isNotNull, isNull, lte, ne } from "drizzle-orm";
import { goals, milestones, projects } from "../db/schema";
import type { Ctx } from "../context";
import { addDays, dayIn, startOfDayUtc, type DateStr } from "@/lib/dates";
import { listEventsBetween } from "./events";
import { listTasks, type TaskWithProject } from "./tasks";

export type DayItem = {
  key: string;
  date: DateStr;
  label: string;
  kind: "planned" | "due" | "milestone" | "project" | "goal";
  color: string | null;
  task?: TaskWithProject;
  href?: string;
};

/** Tout ce que le calendrier affiche entre deux jours inclus. */
export async function getCalendar(ctx: Ctx, from: DateStr, to: DateStr, now = new Date()) {
  const today = dayIn(ctx.tz, now);
  const [events, tasks, projectRows, milestoneRows, goalRows, upcoming] = await Promise.all([
    listEventsBetween(ctx, startOfDayUtc(from, ctx.tz), startOfDayUtc(addDays(to, 1), ctx.tz)),
    listTasks(ctx, { status: ["todo", "in_progress"], today }),
    ctx.db
      .select({ id: projects.id, name: projects.name, color: projects.color, date: projects.dueDate })
      .from(projects)
      .where(and(eq(projects.userId, ctx.userId), isNull(projects.deletedAt), ne(projects.status, "done"), isNotNull(projects.dueDate), gte(projects.dueDate, from), lte(projects.dueDate, to))),
    ctx.db
      .select({ id: milestones.id, title: milestones.title, date: milestones.dueDate, projectId: projects.id, color: projects.color })
      .from(milestones)
      .innerJoin(projects, and(eq(projects.id, milestones.projectId), isNull(projects.deletedAt)))
      .where(and(eq(milestones.userId, ctx.userId), isNull(milestones.deletedAt), eq(milestones.done, false), gte(milestones.dueDate, from), lte(milestones.dueDate, to))),
    ctx.db
      .select({ id: goals.id, title: goals.title, date: goals.dueDate })
      .from(goals)
      .where(and(eq(goals.userId, ctx.userId), isNull(goals.deletedAt), eq(goals.status, "active"), isNotNull(goals.dueDate), gte(goals.dueDate, from), lte(goals.dueDate, to))),
    listEventsBetween(ctx, now, startOfDayUtc(addDays(today, 60), ctx.tz)),
  ]);

  const blocked = new Set(events.filter((e) => e.kind === "time_block" && e.taskId).map((e) => `${e.taskId}:${e.day}`));
  const inRange = (d: string | null): d is string => d !== null && d >= from && d <= to;
  const items: DayItem[] = [
    ...projectRows.map((p) => ({ key: `p${p.id}`, date: p.date!, label: p.name, kind: "project" as const, color: p.color, href: `/projects/${p.id}` })),
    ...milestoneRows.map((m) => ({ key: `m${m.id}`, date: m.date, label: m.title, kind: "milestone" as const, color: m.color, href: `/projects/${m.projectId}?tab=planning` })),
    ...goalRows.map((g) => ({ key: `g${g.id}`, date: g.date!, label: g.title, kind: "goal" as const, color: null, href: "/goals" })),
    ...tasks.flatMap((t) => {
      const base = { label: t.title, color: t.projectColor, task: t };
      const list: DayItem[] = [];
      if (inRange(t.dueDate)) list.push({ ...base, key: `d${t.id}`, date: t.dueDate, kind: "due" });
      // Déjà visible comme échéance ou comme créneau : inutile de la montrer deux fois
      if (inRange(t.scheduledDate) && t.scheduledDate !== t.dueDate && !blocked.has(`${t.id}:${t.scheduledDate}`))
        list.push({ ...base, key: `s${t.id}`, date: t.scheduledDate, kind: "planned" });
      return list;
    }),
  ];
  const hasBlock = new Set(upcoming.filter((e) => e.kind === "time_block").map((e) => e.taskId));
  const rank = { urgent: 0, high: 1, medium: 2, low: 3 };
  const toPlace = tasks
    .filter((t) => !hasBlock.has(t.id))
    .sort((a, b) => rank[a.priority] - rank[b.priority] || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"))
    .slice(0, 8);
  return { events, items, toPlace };
}
export type CalendarData = Awaited<ReturnType<typeof getCalendar>>;
