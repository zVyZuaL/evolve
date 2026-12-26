import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { activityLog, budgetItems, milestones, notes, projectLogs, projectRisks, projects, stakeholders, tasks } from "../db/schema";
import { NotFoundError, type Ctx } from "../context";
import { logActivity } from "./activity";
import { projectCreateSchema, projectUpdateSchema, type ProjectCreateInput, type ProjectUpdateInput } from "../validation";

export type Project = typeof projects.$inferSelect;
export type ProjectWithProgress = Project & { totalTasks: number; doneTasks: number; openTasks: number; overdueTasks: number; progress: number };

/** Progression = tâches terminées / tâches actives (annulées et supprimées exclues). */
export async function listProjectsWithProgress(
  ctx: Ctx,
  opts: { includeDone?: boolean; category?: Project["category"]; ids?: string[]; today?: string } = {},
): Promise<ProjectWithProgress[]> {
  const where = [eq(projects.userId, ctx.userId), isNull(projects.deletedAt)];
  if (!opts.includeDone) where.push(sql`${projects.status} <> 'done'`);
  if (opts.category) where.push(eq(projects.category, opts.category));
  if (opts.ids) where.push(opts.ids.length ? inArray(projects.id, opts.ids) : sql`false`);
  const today = opts.today ?? new Date().toISOString().slice(0, 10);
  const rows = await ctx.db
    .select({
      project: projects,
      total: sql<number>`count(${tasks.id}) filter (where ${tasks.status} <> 'cancelled')`.mapWith(Number),
      done: sql<number>`count(${tasks.id}) filter (where ${tasks.status} = 'done')`.mapWith(Number),
      overdue: sql<number>`count(${tasks.id}) filter (where ${tasks.status} in ('todo','in_progress') and ${tasks.dueDate} < ${today})`.mapWith(Number),
    })
    .from(projects)
    .leftJoin(tasks, and(eq(tasks.projectId, projects.id), isNull(tasks.deletedAt)))
    .where(and(...where))
    .groupBy(projects.id)
    .orderBy(asc(projects.position), asc(projects.createdAt));
  return rows.map(({ project, total, done, overdue }) => ({
    ...project,
    totalTasks: total,
    doneTasks: done,
    openTasks: total - done,
    overdueTasks: overdue,
    progress: project.status === "done" ? 100 : total ? Math.round((done / total) * 100) : 0,
  }));
}

export async function getProject(ctx: Ctx, id: string, today?: string): Promise<ProjectWithProgress> {
  const [p] = await listProjectsWithProgress(ctx, { includeDone: true, ids: [id], today });
  if (!p) throw new NotFoundError("Projet");
  return p;
}

async function assertOwn(ctx: Ctx, id: string) {
  const p = await ctx.db.query.projects.findFirst({ where: and(eq(projects.id, id), eq(projects.userId, ctx.userId), isNull(projects.deletedAt)) });
  if (!p) throw new NotFoundError("Projet");
  return p;
}

export async function createProject(ctx: Ctx, input: ProjectCreateInput): Promise<Project> {
  const data = projectCreateSchema.parse(input);
  const [{ max }] = await ctx.db
    .select({ max: sql<number>`coalesce(max(${projects.position}), -1)`.mapWith(Number) })
    .from(projects)
    .where(eq(projects.userId, ctx.userId));
  const [row] = await ctx.db.insert(projects).values({ ...data, userId: ctx.userId, position: max + 1 }).returning();
  await logActivity(ctx, "project", row.id, "create", { name: row.name });
  return row;
}

export async function updateProject(ctx: Ctx, id: string, input: ProjectUpdateInput): Promise<Project> {
  const patch = projectUpdateSchema.parse(input);
  const before = await assertOwn(ctx, id);
  const start = patch.startDate !== undefined ? patch.startDate : before.startDate;
  const due = patch.dueDate !== undefined ? patch.dueDate : before.dueDate;
  if (start && due && start > due) throw new Error("L'échéance doit être après la date de début");
  const [row] = await ctx.db.update(projects).set(patch).where(eq(projects.id, id)).returning();
  const changes: Record<string, unknown> = {};
  for (const k of Object.keys(patch) as (keyof Project)[]) {
    if (before[k] !== row[k]) changes[k] = { from: before[k], to: row[k] };
  }
  if (Object.keys(changes).length) await logActivity(ctx, "project", id, "update", changes);
  return row;
}

/** Déplacement dans le Kanban : change le statut et place le projet à la position voulue. */
export async function moveProject(ctx: Ctx, id: string, status: Project["status"], index: number): Promise<void> {
  const before = await assertOwn(ctx, id);
  const column = await ctx.db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.userId, ctx.userId), isNull(projects.deletedAt), eq(projects.status, status), sql`${projects.id} <> ${id}`))
    .orderBy(asc(projects.position), asc(projects.createdAt));
  const ids = column.map((c) => c.id);
  ids.splice(Math.max(0, Math.min(index, ids.length)), 0, id);
  for (const [i, pid] of ids.entries()) {
    await ctx.db.update(projects).set(pid === id ? { position: i, status } : { position: i }).where(eq(projects.id, pid));
  }
  if (before.status !== status) await logActivity(ctx, "project", id, "update", { status: { from: before.status, to: status } });
}

export async function deleteProject(ctx: Ctx, id: string): Promise<void> {
  await assertOwn(ctx, id);
  await ctx.db.update(projects).set({ deletedAt: new Date() }).where(eq(projects.id, id));
  await logActivity(ctx, "project", id, "delete");
}

export async function restoreProject(ctx: Ctx, id: string): Promise<void> {
  const [row] = await ctx.db
    .update(projects)
    .set({ deletedAt: null })
    .where(and(eq(projects.id, id), eq(projects.userId, ctx.userId)))
    .returning({ id: projects.id });
  if (!row) throw new NotFoundError("Projet");
  await logActivity(ctx, "project", id, "restore");
}

export type ActivityEntry = typeof activityLog.$inferSelect & { label: string | null };

/** Historique du projet, de ses tâches et de ses registres, du plus récent au plus ancien. */
export async function getProjectActivity(ctx: Ctx, id: string, limit = 50): Promise<ActivityEntry[]> {
  await assertOwn(ctx, id);
  const sources = await Promise.all([
    ctx.db.select({ id: tasks.id, label: tasks.title }).from(tasks).where(eq(tasks.projectId, id)),
    ctx.db.select({ id: milestones.id, label: milestones.title }).from(milestones).where(eq(milestones.projectId, id)),
    ctx.db.select({ id: projectRisks.id, label: projectRisks.title }).from(projectRisks).where(eq(projectRisks.projectId, id)),
    ctx.db.select({ id: budgetItems.id, label: budgetItems.label }).from(budgetItems).where(eq(budgetItems.projectId, id)),
    ctx.db.select({ id: stakeholders.id, label: stakeholders.name }).from(stakeholders).where(eq(stakeholders.projectId, id)),
    ctx.db.select({ id: projectLogs.id, label: projectLogs.title }).from(projectLogs).where(eq(projectLogs.projectId, id)),
  ]);
  const labels = new Map(sources.flat().map((r) => [r.id, r.label]));
  const rows = await ctx.db
    .select()
    .from(activityLog)
    .where(and(eq(activityLog.userId, ctx.userId), inArray(activityLog.entityId, [id, ...labels.keys()])))
    .orderBy(desc(activityLog.createdAt))
    .limit(limit);
  return rows.map((r) => ({ ...r, label: labels.get(r.entityId) ?? null }));
}

export async function listProjectNotes(ctx: Ctx, id: string) {
  await assertOwn(ctx, id);
  return ctx.db
    .select()
    .from(notes)
    .where(and(eq(notes.userId, ctx.userId), eq(notes.projectId, id), isNull(notes.deletedAt)))
    .orderBy(desc(notes.pinned), desc(notes.createdAt));
}
