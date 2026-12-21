import { and, asc, eq, gte, inArray, isNull, lte } from "drizzle-orm";
import { habitLogs, habits } from "../db/schema";
import { NotFoundError, type Ctx } from "../context";
import { logActivity } from "./activity";
import { addDays, dayIn, startOfWeek, type DateStr } from "@/lib/dates";

export type Habit = typeof habits.$inferSelect;
export type HabitToday = Habit & { doneToday: boolean; streak: number; last7: boolean[] };

async function getHabit(ctx: Ctx, id: string) {
  const h = await ctx.db.query.habits.findFirst({ where: and(eq(habits.id, id), eq(habits.userId, ctx.userId)) });
  if (!h) throw new NotFoundError("Habitude");
  return h;
}

/** Série en cours : nombre de jours consécutifs réalisés jusqu'à aujourd'hui (ou hier si pas encore fait). */
export function computeStreak(doneDays: Set<DateStr>, today: DateStr): number {
  let day = doneDays.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (doneDays.has(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

export async function listHabitsForDay(ctx: Ctx, day = dayIn(ctx.tz)): Promise<HabitToday[]> {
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
      streak: computeStreak(set, day),
      last7: Array.from({ length: 7 }, (_, i) => set.has(addDays(day, i - 6))),
    };
  });
}

export async function setHabitDone(ctx: Ctx, habitId: string, done: boolean, day = dayIn(ctx.tz)) {
  await getHabit(ctx, habitId);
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
