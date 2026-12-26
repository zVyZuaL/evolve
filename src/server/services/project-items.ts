import { and, asc, eq, isNull } from "drizzle-orm";
import { budgetItems, milestones, projectLogs, projectRisks, projects, stakeholders, tasks, timeEntries } from "../db/schema";
import { NotFoundError, type Ctx } from "../context";
import { projectItemPatchSchemas, projectItemSchemas, type ProjectItemKind } from "../validation";
import { logActivity } from "./activity";

/**
 * Registres d'un projet : jalons, risques, budget, parties prenantes, temps et journal.
 * Ils partagent les mêmes règles (cloisonnement, validation, historique, suppression réversible),
 * donc le même code. Seuls la table et le schéma de validation changent.
 */
const TABLES = {
  milestone: milestones,
  risk: projectRisks,
  budget: budgetItems,
  stakeholder: stakeholders,
  time: timeEntries,
  log: projectLogs,
} as const;

const NAMES: Record<ProjectItemKind, string> = {
  milestone: "Jalon",
  risk: "Risque",
  budget: "Ligne de budget",
  stakeholder: "Partie prenante",
  time: "Saisie de temps",
  log: "Entrée du journal",
};

export type ProjectItem<K extends ProjectItemKind> = (typeof TABLES)[K]["$inferSelect"];
export type Milestone = ProjectItem<"milestone">;
export type Risk = ProjectItem<"risk">;
export type BudgetItem = ProjectItem<"budget">;
export type Stakeholder = ProjectItem<"stakeholder">;
export type TimeEntry = ProjectItem<"time">;
export type LogEntry = ProjectItem<"log">;

/** Les tables ont toutes ces colonnes : on les manipule à travers l'une d'elles. */
const tableOf = (kind: ProjectItemKind) => TABLES[kind] as unknown as typeof milestones;

export async function assertProject(ctx: Ctx, id: string): Promise<void> {
  const p = await ctx.db.query.projects.findFirst({
    where: and(eq(projects.id, id), eq(projects.userId, ctx.userId), isNull(projects.deletedAt)),
    columns: { id: true },
  });
  if (!p) throw new NotFoundError("Projet");
}

/** Une saisie de temps ne peut viser qu'une tâche du même projet. */
async function assertTaskInProject(ctx: Ctx, taskId: unknown, projectId: string) {
  if (typeof taskId !== "string") return;
  const t = await ctx.db.query.tasks.findFirst({
    where: and(eq(tasks.id, taskId), eq(tasks.userId, ctx.userId), eq(tasks.projectId, projectId), isNull(tasks.deletedAt)),
    columns: { id: true },
  });
  if (!t) throw new NotFoundError("Tâche");
}

async function getItem(ctx: Ctx, kind: ProjectItemKind, id: string) {
  const t = tableOf(kind);
  const [row] = await ctx.db.select().from(t).where(and(eq(t.id, id), eq(t.userId, ctx.userId), isNull(t.deletedAt)));
  if (!row) throw new NotFoundError(NAMES[kind]);
  return row as Record<string, unknown> & { id: string; projectId: string };
}

export async function listItems<K extends ProjectItemKind>(ctx: Ctx, kind: K, projectId: string): Promise<ProjectItem<K>[]> {
  await assertProject(ctx, projectId);
  const t = tableOf(kind);
  const rows = await ctx.db
    .select()
    .from(t)
    .where(and(eq(t.projectId, projectId), eq(t.userId, ctx.userId), isNull(t.deletedAt)))
    .orderBy(asc(t.createdAt));
  return rows as unknown as ProjectItem<K>[];
}

export async function createItem<K extends ProjectItemKind>(ctx: Ctx, kind: K, projectId: string, input: unknown): Promise<ProjectItem<K>> {
  const data = projectItemSchemas[kind].parse(input) as Record<string, unknown>;
  await assertProject(ctx, projectId);
  if (kind === "time") await assertTaskInProject(ctx, data.taskId, projectId);
  const t = tableOf(kind);
  const [row] = await ctx.db
    .insert(t)
    .values({ ...data, projectId, userId: ctx.userId } as typeof milestones.$inferInsert)
    .returning();
  await logActivity(ctx, kind, row.id, "create", { projectId });
  return row as unknown as ProjectItem<K>;
}

export async function updateItem<K extends ProjectItemKind>(ctx: Ctx, kind: K, id: string, input: unknown): Promise<ProjectItem<K>> {
  const patch = projectItemPatchSchemas[kind].parse(input) as Record<string, unknown>;
  const before = await getItem(ctx, kind, id);
  if (kind === "time") await assertTaskInProject(ctx, patch.taskId, before.projectId);
  if (!Object.keys(patch).length) return before as unknown as ProjectItem<K>;
  const t = tableOf(kind);
  const [row] = await ctx.db.update(t).set(patch).where(eq(t.id, id)).returning();
  const after = row as unknown as Record<string, unknown>;
  const changes: Record<string, unknown> = {};
  for (const k of Object.keys(patch)) if (before[k] !== after[k]) changes[k] = { from: before[k], to: after[k] };
  if (Object.keys(changes).length) await logActivity(ctx, kind, id, "update", changes);
  return row as unknown as ProjectItem<K>;
}

export async function deleteItem(ctx: Ctx, kind: ProjectItemKind, id: string): Promise<void> {
  await getItem(ctx, kind, id);
  const t = tableOf(kind);
  await ctx.db.update(t).set({ deletedAt: new Date() }).where(eq(t.id, id));
  await logActivity(ctx, kind, id, "delete");
}

export async function restoreItem(ctx: Ctx, kind: ProjectItemKind, id: string): Promise<void> {
  const t = tableOf(kind);
  const [row] = await ctx.db
    .update(t)
    .set({ deletedAt: null })
    .where(and(eq(t.id, id), eq(t.userId, ctx.userId)))
    .returning({ id: t.id });
  if (!row) throw new NotFoundError(NAMES[kind]);
  await logActivity(ctx, kind, id, "restore");
}
