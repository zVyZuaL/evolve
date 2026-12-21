import { and, eq, gte, inArray, isNull, lt, notInArray, or } from "drizzle-orm";
import { events, projects, tasks } from "../db/schema";
import type { Ctx } from "../context";
import { addDays, dayIn, diffDays, startOfDayUtc, type DateStr } from "@/lib/dates";
import { getPreferences } from "./preferences";
import { rescheduleTask } from "./tasks";
import { logActivity } from "./activity";

/**
 * Planification intelligente : répartit les tâches non planifiées sur les prochains jours
 * selon leur priorité, leur échéance, leur durée et le temps disponible chaque jour
 * (capacité quotidienne moins les rendez-vous). Rien n'est modifié tant que le plan
 * n'est pas validé (applyPlan).
 */

export const DEFAULT_ESTIMATE = 30;
const PRIORITY_WEIGHT = { urgent: 100, high: 60, medium: 30, low: 10 } as const;

export type PlanTask = {
  id: string;
  title: string;
  priority: keyof typeof PRIORITY_WEIGHT;
  dueDate: string | null;
  estimateMinutes: number | null;
  projectName?: string | null;
  projectColor?: string | null;
};

export type PlanDay = { date: DateStr; capacity: number; busy: number; fixed: number; planned: number; tasks: (PlanTask & { minutes: number })[] };

export type Plan = {
  days: PlanDay[];
  /** Tâches sans place avant leur échéance : placées le jour le moins chargé, à surveiller */
  atRisk: string[];
  /** Tâches sans échéance proche qui ne tiennent pas dans l'horizon */
  unplanned: PlanTask[];
};

export function scoreTask(t: PlanTask, today: DateStr): number {
  let s = PRIORITY_WEIGHT[t.priority];
  if (t.dueDate) {
    const d = diffDays(t.dueDate, today);
    s += d < 0 ? 80 : Math.max(0, 50 - 7 * d);
  }
  return s;
}

/** Fonction pure : testable sans base de données. */
export function computePlan(input: {
  today: DateStr;
  days: number;
  capacity: number;
  tasks: PlanTask[];
  /** minutes déjà occupées par jour : rendez-vous */
  busy?: Record<DateStr, number>;
  /** minutes déjà occupées par jour : tâches déjà planifiées */
  fixed?: Record<DateStr, number>;
}): Plan {
  const days: PlanDay[] = Array.from({ length: input.days }, (_, i) => {
    const date = addDays(input.today, i);
    return { date, capacity: input.capacity, busy: input.busy?.[date] ?? 0, fixed: input.fixed?.[date] ?? 0, planned: 0, tasks: [] };
  });
  const free = (d: PlanDay) => d.capacity - d.busy - d.fixed - d.planned;
  const last = days[days.length - 1].date;
  const atRisk: string[] = [];
  const unplanned: PlanTask[] = [];

  const sorted = [...input.tasks].sort(
    (a, b) => scoreTask(b, input.today) - scoreTask(a, input.today) || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"),
  );

  for (const t of sorted) {
    const minutes = t.estimateMinutes ?? DEFAULT_ESTIMATE;
    const deadline = t.dueDate && t.dueDate < last ? (t.dueDate < input.today ? input.today : t.dueDate) : last;
    const window = days.filter((d) => d.date <= deadline);
    let target = window.find((d) => free(d) >= minutes);
    if (!target) {
      const hardDeadline = t.dueDate !== null && t.dueDate <= last;
      if (!hardDeadline) {
        unplanned.push(t);
        continue;
      }
      // Pas de place avant l'échéance : jour le moins chargé, signalé comme à risque
      target = window.reduce((best, d) => (free(d) > free(best) ? d : best), window[0]);
      atRisk.push(t.id);
    }
    target.planned += minutes;
    target.tasks.push({ ...t, minutes });
  }
  return { days, atRisk, unplanned };
}

/** Construit un plan à partir des données réelles de l'utilisateur. */
export async function buildPlan(ctx: Ctx, opts: { days?: number; today?: DateStr } = {}): Promise<Plan & { capacity: number }> {
  const today = opts.today ?? dayIn(ctx.tz);
  const n = opts.days ?? 7;
  const end = addDays(today, n);
  const prefs = await getPreferences(ctx.db, ctx.userId);

  const open = and(eq(tasks.userId, ctx.userId), isNull(tasks.deletedAt), notInArray(tasks.status, ["done", "cancelled"]));
  // À planifier : sans date de planification, ou planifiées dans le passé
  const candidates = await ctx.db
    .select({
      id: tasks.id,
      title: tasks.title,
      priority: tasks.priority,
      dueDate: tasks.dueDate,
      estimateMinutes: tasks.estimateMinutes,
      projectName: projects.name,
      projectColor: projects.color,
    })
    .from(tasks)
    .leftJoin(projects, eq(projects.id, tasks.projectId))
    .where(and(open, or(isNull(tasks.scheduledDate), lt(tasks.scheduledDate, today))));

  const fixedRows = await ctx.db
    .select({ date: tasks.scheduledDate, estimate: tasks.estimateMinutes })
    .from(tasks)
    .where(and(open, gte(tasks.scheduledDate, today), lt(tasks.scheduledDate, end)));
  const fixed: Record<string, number> = {};
  for (const r of fixedRows) fixed[r.date!] = (fixed[r.date!] ?? 0) + (r.estimate ?? DEFAULT_ESTIMATE);

  const evRows = await ctx.db
    .select({ startAt: events.startAt, endAt: events.endAt })
    .from(events)
    .where(
      and(
        eq(events.userId, ctx.userId),
        isNull(events.deletedAt),
        eq(events.allDay, false),
        inArray(events.kind, ["appointment", "time_block"]),
        gte(events.endAt, startOfDayUtc(today, ctx.tz)),
        lt(events.startAt, startOfDayUtc(end, ctx.tz)),
      ),
    );
  const busy: Record<string, number> = {};
  for (const e of evRows) {
    const d = dayIn(ctx.tz, e.startAt);
    busy[d] = (busy[d] ?? 0) + Math.round((e.endAt.getTime() - e.startAt.getTime()) / 60000);
  }

  const plan = computePlan({ today, days: n, capacity: prefs.dailyCapacityMinutes, tasks: candidates, busy, fixed });
  return { ...plan, capacity: prefs.dailyCapacityMinutes };
}

/** Applique un plan validé par l'utilisateur. */
export async function applyPlan(ctx: Ctx, assignments: { taskId: string; date: DateStr }[]): Promise<number> {
  for (const a of assignments) await rescheduleTask(ctx, a.taskId, a.date);
  if (assignments.length) await logActivity(ctx, "task", "planner", "update", { planned: assignments.length });
  return assignments.length;
}
