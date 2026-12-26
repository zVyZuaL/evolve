import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { goalSteps, goals, projects } from "../db/schema";
import { NotFoundError, type Ctx } from "../context";
import {
  goalCreateSchema,
  goalStepCreateSchema,
  goalStepUpdateSchema,
  goalUpdateSchema,
  type GoalCreateInput,
  type GoalStepInput,
  type GoalStepUpdateInput,
  type GoalUpdateInput,
} from "../validation";
import { logActivity } from "./activity";
import { assertProject } from "./project-items";

export type Goal = typeof goals.$inferSelect;
export type GoalStep = typeof goalSteps.$inferSelect;
export type GoalWithProgress = Goal & { projectName: string | null; projectColor: string | null; stepList: GoalStep[]; steps: number; doneSteps: number; progress: number };

/** Progression = étapes terminées / étapes ; un objectif atteint vaut toujours 100 %. */
export async function listGoals(ctx: Ctx, opts: { status?: Goal["status"] } = {}): Promise<GoalWithProgress[]> {
  const list = await ctx.db
    .select({ goal: goals, projectName: projects.name, projectColor: projects.color })
    .from(goals)
    .leftJoin(projects, and(eq(projects.id, goals.projectId), isNull(projects.deletedAt)))
    .where(and(eq(goals.userId, ctx.userId), isNull(goals.deletedAt), opts.status ? eq(goals.status, opts.status) : undefined))
    .orderBy(asc(goals.dueDate), asc(goals.createdAt));
  if (!list.length) return [];
  const steps = await ctx.db
    .select()
    .from(goalSteps)
    .where(inArray(goalSteps.goalId, list.map((g) => g.goal.id)))
    .orderBy(asc(goalSteps.position), asc(goalSteps.createdAt));
  return list.map(({ goal, ...project }) => {
    const stepList = steps.filter((x) => x.goalId === goal.id);
    const done = stepList.filter((x) => x.done).length;
    const progress = goal.status === "achieved" ? 100 : stepList.length ? Math.round((done / stepList.length) * 100) : 0;
    return { ...goal, ...project, stepList, steps: stepList.length, doneSteps: done, progress };
  });
}

export const listActiveGoals = (ctx: Ctx) => listGoals(ctx, { status: "active" });

async function getGoal(ctx: Ctx, id: string): Promise<Goal> {
  const g = await ctx.db.query.goals.findFirst({ where: and(eq(goals.id, id), eq(goals.userId, ctx.userId), isNull(goals.deletedAt)) });
  if (!g) throw new NotFoundError("Objectif");
  return g;
}

/** Crée l'objectif et, si besoin, ses premières étapes. */
export async function createGoal(ctx: Ctx, input: GoalCreateInput, steps: string[] = []): Promise<Goal> {
  const data = goalCreateSchema.parse(input);
  const titles = steps.map((s) => s.trim()).filter(Boolean).map((title) => goalStepCreateSchema.parse({ title }).title);
  if (data.projectId) await assertProject(ctx, data.projectId);
  const [row] = await ctx.db.insert(goals).values({ ...data, userId: ctx.userId }).returning();
  if (titles.length) await ctx.db.insert(goalSteps).values(titles.map((title, position) => ({ goalId: row.id, title, position })));
  await logActivity(ctx, "goal", row.id, "create", { title: row.title });
  return row;
}

export async function updateGoal(ctx: Ctx, id: string, input: GoalUpdateInput): Promise<Goal> {
  const patch = goalUpdateSchema.parse(input);
  const before = await getGoal(ctx, id);
  if (!Object.keys(patch).length) return before;
  if (patch.projectId && patch.projectId !== before.projectId) await assertProject(ctx, patch.projectId);
  const [row] = await ctx.db.update(goals).set(patch).where(eq(goals.id, id)).returning();
  const changes: Record<string, unknown> = {};
  for (const k of Object.keys(patch) as (keyof Goal)[]) if (before[k] !== row[k]) changes[k] = { from: before[k], to: row[k] };
  if (Object.keys(changes).length) await logActivity(ctx, "goal", id, "update", changes);
  return row;
}

export async function deleteGoal(ctx: Ctx, id: string): Promise<void> {
  await getGoal(ctx, id);
  await ctx.db.update(goals).set({ deletedAt: new Date() }).where(eq(goals.id, id));
  await logActivity(ctx, "goal", id, "delete");
}

export async function restoreGoal(ctx: Ctx, id: string): Promise<void> {
  const [row] = await ctx.db.update(goals).set({ deletedAt: null }).where(and(eq(goals.id, id), eq(goals.userId, ctx.userId))).returning({ id: goals.id });
  if (!row) throw new NotFoundError("Objectif");
  await logActivity(ctx, "goal", id, "restore");
}

/* ---------------- Étapes ---------------- */

async function getStep(ctx: Ctx, id: string): Promise<GoalStep> {
  const [row] = await ctx.db
    .select({ step: goalSteps })
    .from(goalSteps)
    .innerJoin(goals, and(eq(goals.id, goalSteps.goalId), eq(goals.userId, ctx.userId), isNull(goals.deletedAt)))
    .where(eq(goalSteps.id, id));
  if (!row) throw new NotFoundError("Étape");
  return row.step;
}

export async function addStep(ctx: Ctx, goalId: string, input: GoalStepInput): Promise<GoalStep> {
  const data = goalStepCreateSchema.parse(input);
  await getGoal(ctx, goalId);
  const [{ next }] = await ctx.db.select({ next: sql<number>`coalesce(max(${goalSteps.position}), -1) + 1`.mapWith(Number) }).from(goalSteps).where(eq(goalSteps.goalId, goalId));
  const [row] = await ctx.db.insert(goalSteps).values({ ...data, goalId, position: next, completedAt: data.done ? new Date() : null }).returning();
  await logActivity(ctx, "goal", goalId, "update", { step: { to: row.title } });
  return row;
}

export async function updateStep(ctx: Ctx, id: string, input: GoalStepUpdateInput): Promise<GoalStep> {
  const patch = goalStepUpdateSchema.parse(input);
  const before = await getStep(ctx, id);
  if (!Object.keys(patch).length) return before;
  const [row] = await ctx.db
    .update(goalSteps)
    .set({ ...patch, ...(patch.done !== undefined && patch.done !== before.done ? { completedAt: patch.done ? new Date() : null } : {}) })
    .where(eq(goalSteps.id, id))
    .returning();
  await logActivity(ctx, "goal", row.goalId, "update", { step: { from: { title: before.title, done: before.done }, to: { title: row.title, done: row.done } } });
  return row;
}

export async function deleteStep(ctx: Ctx, id: string): Promise<GoalStep> {
  const step = await getStep(ctx, id);
  await ctx.db.delete(goalSteps).where(eq(goalSteps.id, id));
  await logActivity(ctx, "goal", step.goalId, "update", { step: { from: { title: step.title, done: step.done } } });
  return step;
}
