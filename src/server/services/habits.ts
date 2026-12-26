import { and, asc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { habitLogs, habits } from "../db/schema";
import { NotFoundError, type Ctx } from "../context";
import { logActivity } from "./activity";
import { addDays, dayIn, startOfWeek, type DateStr } from "@/lib/dates";
import { computeStreaks, countBetween, expectedBetween, periodOf } from "@/lib/habits";
import { habitInputSchema, type HabitInput } from "../validation";

export type Habit = typeof habits.$inferSelect;
export type HabitToday = Habit & { doneToday: boolean; streak: number; last7: boolean[] };

async function getHabit(ctx: Ctx, id: string) {
  const h = await ctx.db.query.habits.findFirst({ where: and(eq(habits.id, id), eq(habits.userId, ctx.userId)) });
  if (!h) throw new NotFoundError("Habitude");
  return h;
}

export async function listHabitsForDay(ctx: Ctx, day = dayIn(ctx.tz), weekStartsOn = 1): Promise<HabitToday[]> {
  const list = await ctx.db
    .select()
    .from(habits)
    .where(and(eq(habits.userId, ctx.userId), isNull(habits.archivedAt)))
    .orderBy(asc(habits.position), asc(habits.createdAt));
  if (!list.length) return [];

  const from = addDays(day, -365);
  const logs = await ctx.db
    .select({ habitId: habitLogs.habitId, date: habitLogs.date })
    .from(habitLogs)
    .where(and(inArray(habitLogs.habitId, list.map((h) => h.id)), gte(habitLogs.date, from), lte(habitLogs.date, day)));

  const byHabit = new Map<string, Set<DateStr>>();
  for (const l of logs) {
    if (!byHabit.has(l.habitId)) byHabit.set(l.habitId, new Set());
    byHabit.get(l.habitId)!.add(l.date);
  }
  return list.map((h) => {
    const set = byHabit.get(h.id) ?? new Set<DateStr>();
    return {
      ...h,
      doneToday: set.has(day),
      streak: computeStreaks(h, set, day, weekStartsOn).current,
      last7: Array.from({ length: 7 }, (_, i) => set.has(addDays(day, i - 6))),
    };
  });
}

export async function setHabitDone(ctx: Ctx, habitId: string, done: boolean, day = dayIn(ctx.tz)) {
  await getHabit(ctx, habitId);
  if (day > dayIn(ctx.tz)) throw new Error("Impossible de cocher un jour à venir");
  if (done) {
    await ctx.db.insert(habitLogs).values({ habitId, date: day }).onConflictDoNothing();
  } else {
    await ctx.db.delete(habitLogs).where(and(eq(habitLogs.habitId, habitId), eq(habitLogs.date, day)));
  }
  await logActivity(ctx, "habit", habitId, done ? "complete" : "reopen", { date: day });
}

/** Taux de réalisation des habitudes quotidiennes sur la semaine en cours (jusqu'à aujourd'hui). */
export async function weeklyHabitRate(ctx: Ctx, today = dayIn(ctx.tz), weekStartsOn = 1) {
  const start = startOfWeek(today, weekStartsOn);
  const list = await ctx.db
    .select({ id: habits.id })
    .from(habits)
    .where(and(eq(habits.userId, ctx.userId), isNull(habits.archivedAt), eq(habits.frequency, "daily")));
  if (!list.length) return { done: 0, expected: 0, rate: null as number | null };
  const logs = await ctx.db
    .select({ id: habitLogs.id })
    .from(habitLogs)
    .where(and(inArray(habitLogs.habitId, list.map((h) => h.id)), gte(habitLogs.date, start), lte(habitLogs.date, today)));
  const days = Math.round((Date.parse(today) - Date.parse(start)) / 86_400_000) + 1;
  const expected = list.length * days;
  return { done: logs.length, expected, rate: expected ? logs.length / expected : null };
}

/* ---------------- Gestion ---------------- */

export async function createHabit(ctx: Ctx, input: HabitInput): Promise<Habit> {
  const data = habitInputSchema.parse(input);
  const [{ next }] = await ctx.db.select({ next: sql<number>`coalesce(max(${habits.position}), -1) + 1`.mapWith(Number) }).from(habits).where(eq(habits.userId, ctx.userId));
  const [row] = await ctx.db.insert(habits).values({ ...data, userId: ctx.userId, position: next }).returning();
  await logActivity(ctx, "habit", row.id, "create", { name: row.name });
  return row;
}

export async function updateHabit(ctx: Ctx, id: string, input: HabitInput): Promise<Habit> {
  const data = habitInputSchema.parse(input);
  await getHabit(ctx, id);
  const [row] = await ctx.db.update(habits).set(data).where(eq(habits.id, id)).returning();
  await logActivity(ctx, "habit", id, "update", { name: row.name });
  return row;
}

/** Arrêter une habitude garde son historique ; elle peut être reprise plus tard. */
export async function setHabitArchived(ctx: Ctx, id: string, archived: boolean): Promise<void> {
  await getHabit(ctx, id);
  await ctx.db.update(habits).set({ archivedAt: archived ? new Date() : null }).where(eq(habits.id, id));
  await logActivity(ctx, "habit", id, archived ? "delete" : "restore");
}

export const listArchivedHabits = (ctx: Ctx) =>
  ctx.db.query.habits.findMany({ where: and(eq(habits.userId, ctx.userId), sql`${habits.archivedAt} is not null`), orderBy: asc(habits.name) });

/* ---------------- Suivi et statistiques ---------------- */

const CHART_WEEKS = 12;

/** Suivi des habitudes entre deux jours, avec séries, régularité sur 30 jours et par semaine. */
export async function getHabitTracking(ctx: Ctx, from: DateStr, to: DateStr, opts: { today?: DateStr; weekStartsOn?: number } = {}) {
  const today = opts.today ?? dayIn(ctx.tz);
  const ws = opts.weekStartsOn ?? 1;
  const list = await ctx.db
    .select()
    .from(habits)
    .where(and(eq(habits.userId, ctx.userId), isNull(habits.archivedAt)))
    .orderBy(asc(habits.position), asc(habits.createdAt));
  const logs = list.length
    ? await ctx.db.select({ habitId: habitLogs.habitId, date: habitLogs.date }).from(habitLogs).where(inArray(habitLogs.habitId, list.map((h) => h.id)))
    : [];
  const rows = list.map((h) => {
    const done = new Set(logs.filter((l) => l.habitId === h.id).map((l) => l.date));
    const created = dayIn(ctx.tz, h.createdAt);
    const first = [...done].sort()[0];
    // Le suivi commence à la création, ou plus tôt si des jours passés ont été cochés
    const since = first && first < created ? first : created;
    const period = periodOf(h, today, ws);
    const month = expectedBetween(h, done, since, addDays(today, -29), today);
    return {
      habit: h,
      since,
      done,
      days: [...done].filter((d) => d >= from && d <= to),
      ...computeStreaks(h, done, today, ws),
      periodCount: countBetween(done, period.start, period.end),
      rate30: month.expected ? Math.round((month.done / month.expected) * 100) : null,
    };
  });
  const currentWeek = startOfWeek(today, ws);
  const weeks = Array.from({ length: CHART_WEEKS }, (_, i) => {
    const start = addDays(currentWeek, 7 * (i - CHART_WEEKS + 1));
    const end = addDays(start, 6);
    const totals = rows
      .filter((r) => r.habit.frequency !== "monthly")
      .map((r) => expectedBetween(r.habit, r.done, r.since, start, end < today ? end : today));
    const expected = totals.reduce((s, t) => s + t.expected, 0);
    const count = totals.reduce((s, t) => s + t.done, 0);
    return { start, done: count, expected, rate: expected ? Math.round((count / expected) * 100) : null };
  });
  return { rows: rows.map(({ habit, days, current, best, periodCount, rate30 }) => ({ habit, days, current, best, periodCount, rate30 })), weeks };
}
export type HabitTracking = Awaited<ReturnType<typeof getHabitTracking>>;
