import { and, asc, eq, getTableColumns, isNull, sql, inArray, ne } from "drizzle-orm";
import { tasks, projects } from "../db/schema";
import { NotFoundError, type Ctx } from "../context";
import { logActivity } from "./activity";
import { taskCreateSchema, taskUpdateSchema, type TaskCreateInput, type TaskUpdateInput, dateStr } from "../validation";
import { dayIn } from "@/lib/dates";
import { nextOccurrence } from "@/lib/recurrence";

export type Task = typeof tasks.$inferSelect;
export type TaskWithProject = Task & { projectName: string | null; projectColor: string | null };

const MAX_FOCUS = 3;

async function assertOwnProject(ctx: Ctx, projectId: string | null | undefined) {
  if (!projectId) return;
  const p = await ctx.db.query.projects.findFirst({
    where: and(eq(projects.id, projectId), eq(projects.userId, ctx.userId), isNull(projects.deletedAt)),
    columns: { id: true },
  });
  if (!p) throw new NotFoundError("Projet");
}

export async function getTask(ctx: Ctx, id: string): Promise<Task> {
  const t = await ctx.db.query.tasks.findFirst({
    where: and(eq(tasks.id, id), eq(tasks.userId, ctx.userId), isNull(tasks.deletedAt)),
  });
  if (!t) throw new NotFoundError("Tâche");
  return t;
}

export async function createTask(ctx: Ctx, input: TaskCreateInput): Promise<Task> {
  const data = taskCreateSchema.parse(input);
  await assertOwnProject(ctx, data.projectId);
  const [row] = await ctx.db
    .insert(tasks)
    .values({ ...data, userId: ctx.userId, completedAt: data.status === "done" ? new Date() : null })
    .returning();
  await logActivity(ctx, "task", row.id, "create", { title: row.title });
  return row;
}

export async function updateTask(ctx: Ctx, id: string, input: TaskUpdateInput): Promise<Task> {
  const patch = taskUpdateSchema.parse(input);
  const before = await getTask(ctx, id);
  if (patch.projectId !== undefined) await assertOwnProject(ctx, patch.projectId);

  const extra: Partial<Task> = {};
  if (patch.status && patch.status !== before.status) {
    extra.completedAt = patch.status === "done" ? new Date() : null;
    if (patch.status === "done") Object.assign(extra, { focusDate: null, focusRank: null });
  }
  const [row] = await ctx.db
    .update(tasks)
    .set({ ...patch, ...extra })
    .where(and(eq(tasks.id, id), eq(tasks.userId, ctx.userId)))
    .returning();

  const changes: Record<string, unknown> = {};
  for (const k of Object.keys(patch) as (keyof Task)[]) {
    if (before[k] !== row[k]) changes[k] = { from: before[k], to: row[k] };
  }
  if (Object.keys(changes).length) await logActivity(ctx, "task", id, "update", changes);
  return row;
}

/**
 * Coche / décoche une tâche. Si la tâche se répète, la prochaine occurrence est créée
 * automatiquement à partir de son échéance (ou d'aujourd'hui).
 */
export async function setTaskDone(ctx: Ctx, id: string, done: boolean): Promise<{ task: Task; next?: Task }> {
  const before = await getTask(ctx, id);
  if ((before.status === "done") === done) return { task: before };
  const [task] = await ctx.db
    .update(tasks)
    .set(
      done
        ? { status: "done", completedAt: new Date(), focusDate: null, focusRank: null }
        : { status: "todo", completedAt: null },
    )
    .where(and(eq(tasks.id, id), eq(tasks.userId, ctx.userId)))
    .returning();
  await logActivity(ctx, "task", id, done ? "complete" : "reopen");

  let next: Task | undefined;
  if (done && before.recurrence) {
    const base = before.dueDate ?? before.scheduledDate ?? dayIn(ctx.tz);
    const nextDate = nextOccurrence(before.recurrence, base);
    // Évite les doublons si la tâche est cochée / décochée plusieurs fois
    const existing = nextDate
      ? await ctx.db.query.tasks.findFirst({
          where: and(
            eq(tasks.userId, ctx.userId),
            eq(tasks.recurrenceParentId, before.recurrenceParentId ?? before.id),
            eq(tasks.dueDate, nextDate),
            isNull(tasks.deletedAt),
          ),
        })
      : undefined;
    if (nextDate && !existing) {
      [next] = await ctx.db
        .insert(tasks)
        .values({
          userId: ctx.userId,
          title: before.title,
          description: before.description,
          projectId: before.projectId,
          goalId: before.goalId,
          category: before.category,
          priority: before.priority,
          estimateMinutes: before.estimateMinutes,
          recurrence: before.recurrence,
          recurrenceParentId: before.recurrenceParentId ?? before.id,
          dueDate: before.dueDate ? nextDate : null,
          scheduledDate: before.dueDate ? null : nextDate,
        })
        .returning();
      await logActivity(ctx, "task", next.id, "create", { title: next.title, recurrenceOf: before.id });
    }
  }
  return { task, next };
}

/** Déplace une tâche à un autre jour (planification). */
export async function rescheduleTask(ctx: Ctx, id: string, date: string | null): Promise<Task> {
  if (date !== null) dateStr.parse(date);
  return updateTask(ctx, id, { scheduledDate: date });
}

export async function deleteTask(ctx: Ctx, id: string): Promise<void> {
  await getTask(ctx, id);
  await ctx.db.update(tasks).set({ deletedAt: new Date(), focusDate: null, focusRank: null }).where(eq(tasks.id, id));
  await logActivity(ctx, "task", id, "delete");
}

export async function restoreTask(ctx: Ctx, id: string): Promise<void> {
  const [row] = await ctx.db
    .update(tasks)
    .set({ deletedAt: null })
    .where(and(eq(tasks.id, id), eq(tasks.userId, ctx.userId)))
    .returning({ id: tasks.id });
  if (!row) throw new NotFoundError("Tâche");
  await logActivity(ctx, "task", id, "restore");
}

/**
 * Ajoute une tâche aux priorités du jour (max 3) ou l'en retire (rank = null).
 * Les rangs restent compacts : 1, 2, 3.
 */
export async function setFocus(ctx: Ctx, id: string, focused: boolean, day = dayIn(ctx.tz)): Promise<void> {
  const task = await getTask(ctx, id);
  const current = await ctx.db
    .select({ id: tasks.id })
    .from(tasks)
    .where(and(eq(tasks.userId, ctx.userId), eq(tasks.focusDate, day), isNull(tasks.deletedAt), ne(tasks.id, id)))
    .orderBy(asc(tasks.focusRank));

  if (focused) {
    if (task.status === "done") throw new Error("Une tâche terminée ne peut pas être une priorité.");
    if (task.focusDate === day) return;
    if (current.length >= MAX_FOCUS) throw new Error("Tu as déjà 3 priorités aujourd'hui. Retires-en une d'abord.");
    await ctx.db.update(tasks).set({ focusDate: day, focusRank: current.length + 1 }).where(eq(tasks.id, id));
  } else {
    await ctx.db.update(tasks).set({ focusDate: null, focusRank: null }).where(eq(tasks.id, id));
    // Recompacte les rangs
    for (const [i, t] of current.entries()) {
      await ctx.db.update(tasks).set({ focusRank: i + 1 }).where(eq(tasks.id, t.id));
    }
  }
  await logActivity(ctx, "task", id, "update", { focus: focused ? day : null });
}

export type TaskFilters = {
  status?: Task["status"][];
  projectId?: string;
  priority?: Task["priority"][];
};

export async function listTasks(ctx: Ctx, f: TaskFilters = {}): Promise<TaskWithProject[]> {
  const where = [eq(tasks.userId, ctx.userId), isNull(tasks.deletedAt)];
  if (f.status?.length) where.push(inArray(tasks.status, f.status));
  if (f.priority?.length) where.push(inArray(tasks.priority, f.priority));
  if (f.projectId) where.push(eq(tasks.projectId, f.projectId));
  return ctx.db
    .select({ ...taskColumns, projectName: projects.name, projectColor: projects.color })
    .from(tasks)
    .leftJoin(projects, eq(projects.id, tasks.projectId))
    .where(and(...where))
    .orderBy(priorityOrder, sql`${tasks.dueDate} asc nulls last`, asc(tasks.createdAt));
}

/** Tri par priorité : urgente > haute > moyenne > basse */
export const priorityOrder = sql`case ${tasks.priority} when 'urgent' then 0 when 'high' then 1 when 'medium' then 2 else 3 end`;

const taskColumns = getTableColumns(tasks);
export { taskColumns };
