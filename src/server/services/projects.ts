import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { projects, tasks } from "../db/schema";
import type { Ctx } from "../context";

export type Project = typeof projects.$inferSelect;
export type ProjectWithProgress = Project & { totalTasks: number; doneTasks: number; progress: number };

/** Progression = tâches terminées / tâches actives (annulées et supprimées exclues). */
export async function listProjectsWithProgress(
  ctx: Ctx,
  opts: { includeDone?: boolean } = {},
): Promise<ProjectWithProgress[]> {
  const where = [eq(projects.userId, ctx.userId), isNull(projects.deletedAt)];
  if (!opts.includeDone) where.push(sql`${projects.status} <> 'done'`);
  const rows = await ctx.db
    .select({
      project: projects,
      total: sql<number>`count(${tasks.id}) filter (where ${tasks.status} <> 'cancelled')`.mapWith(Number),
      done: sql<number>`count(${tasks.id}) filter (where ${tasks.status} = 'done')`.mapWith(Number),
    })
    .from(projects)
    .leftJoin(tasks, and(eq(tasks.projectId, projects.id), isNull(tasks.deletedAt)))
    .where(and(...where))
    .groupBy(projects.id)
    .orderBy(asc(projects.position), asc(projects.createdAt));
  return rows.map(({ project, total, done }) => ({
    ...project,
    totalTasks: total,
    doneTasks: done,
    progress: project.status === "done" ? 100 : total ? Math.round((done / total) * 100) : 0,
  }));
}
