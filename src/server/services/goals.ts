import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { goalSteps, goals } from "../db/schema";
import type { Ctx } from "../context";

export type Goal = typeof goals.$inferSelect;
export type GoalWithProgress = Goal & { steps: number; doneSteps: number; progress: number };

export async function listActiveGoals(ctx: Ctx): Promise<GoalWithProgress[]> {
  const list = await ctx.db
    .select()
    .from(goals)
    .where(and(eq(goals.userId, ctx.userId), eq(goals.status, "active"), isNull(goals.deletedAt)))
    .orderBy(asc(goals.dueDate), asc(goals.createdAt));
  if (!list.length) return [];
  const steps = await ctx.db
    .select({ goalId: goalSteps.goalId, done: goalSteps.done })
    .from(goalSteps)
    .where(inArray(goalSteps.goalId, list.map((g) => g.id)));
  return list.map((g) => {
    const s = steps.filter((x) => x.goalId === g.id);
    const done = s.filter((x) => x.done).length;
    return { ...g, steps: s.length, doneSteps: done, progress: s.length ? Math.round((done / s.length) * 100) : 0 };
  });
}
