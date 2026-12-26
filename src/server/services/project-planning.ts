import { and, asc, eq, inArray, isNull, ne } from "drizzle-orm";
import { raciAssignments, stakeholders, taskDependencies, tasks } from "../db/schema";
import { NotFoundError, type Ctx } from "../context";
import { planningSchema, raciRoleEnum, type PlanningInput } from "../validation";
import { computeShifts, computeSlack, createsCycle, findConflicts, taskSpan, type Dep, type PlannedTask } from "@/lib/planning";
import { logActivity } from "./activity";
import { listItems, type Milestone } from "./project-items";
import { getTask, updateTask, type Task } from "./tasks";

export type PlanningTask = Pick<Task, "id" | "title" | "status" | "startDate" | "dueDate" | "scheduledDate" | "milestoneId"> & {
  span: { start: string; end: string } | null;
  predecessorIds: string[];
  /** Jours de marge ; null si la tâche n'a aucune dépendance */
  slack: number | null;
};

export type ProjectPlanning = { tasks: PlanningTask[]; deps: Dep[]; milestones: Milestone[]; conflicts: Dep[] };

const toPlanned = (list: PlanningTask[]): PlannedTask[] =>
  list.flatMap((t) => (t.span ? [{ id: t.id, ...t.span, done: t.status === "done" }] : []));

/** Planning du projet : tâches (hors annulées), dépendances, jalons, marges et conflits. */
export async function getProjectPlanning(ctx: Ctx, projectId: string): Promise<ProjectPlanning> {
  const milestoneRows = await listItems(ctx, "milestone", projectId);
  const rows = await ctx.db
    .select({
      id: tasks.id,
      title: tasks.title,
      status: tasks.status,
      startDate: tasks.startDate,
      dueDate: tasks.dueDate,
      scheduledDate: tasks.scheduledDate,
      milestoneId: tasks.milestoneId,
    })
    .from(tasks)
    .where(and(eq(tasks.projectId, projectId), eq(tasks.userId, ctx.userId), isNull(tasks.deletedAt), ne(tasks.status, "cancelled")))
    .orderBy(asc(tasks.createdAt));
  const ids = new Set(rows.map((r) => r.id));
  const deps = ids.size
    ? (await ctx.db.select().from(taskDependencies).where(inArray(taskDependencies.successorId, [...ids]))).filter((d) => ids.has(d.predecessorId))
    : [];
  const liveMilestones = new Set(milestoneRows.map((m) => m.id));
  const list: PlanningTask[] = rows.map((r) => ({
    ...r,
    milestoneId: r.milestoneId && liveMilestones.has(r.milestoneId) ? r.milestoneId : null,
    span: taskSpan(r),
    predecessorIds: deps.filter((d) => d.successorId === r.id).map((d) => d.predecessorId),
    slack: null,
  }));
  const planned = toPlanned(list);
  const slack = planned.length ? computeSlack(planned, deps) : new Map<string, number>();
  for (const t of list) t.slack = slack.get(t.id) ?? null;
  list.sort((a, b) => (a.span?.start ?? "9999").localeCompare(b.span?.start ?? "9999") || (a.span?.end ?? "").localeCompare(b.span?.end ?? ""));
  milestoneRows.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  return { tasks: list, deps, milestones: milestoneRows, conflicts: findConflicts(planned, deps) };
}

/** Dates, jalon et prédécesseurs d'une tâche. Tout est vérifié avant la première écriture. */
export async function setTaskPlanning(ctx: Ctx, taskId: string, input: PlanningInput): Promise<void> {
  const { predecessorIds, ...patch } = planningSchema.parse(input);
  const task = await getTask(ctx, taskId);
  if (!task.projectId) throw new Error("Rattache d'abord cette tâche à un projet");
  const wanted = [...new Set(predecessorIds)];
  const planning = await getProjectPlanning(ctx, task.projectId);
  const known = new Set(planning.tasks.map((t) => t.id));
  if (wanted.some((id) => !known.has(id))) throw new NotFoundError("Tâche précédente");
  if (createsCycle(planning.deps, taskId, wanted)) throw new Error("Impossible : ces tâches dépendraient l'une de l'autre en boucle");

  await updateTask(ctx, taskId, patch);
  const before = planning.deps.filter((d) => d.successorId === taskId).map((d) => d.predecessorId);
  if (before.length === wanted.length && before.every((id) => wanted.includes(id))) return;
  await ctx.db.transaction(async (tx) => {
    await tx.delete(taskDependencies).where(eq(taskDependencies.successorId, taskId));
    if (wanted.length) await tx.insert(taskDependencies).values(wanted.map((predecessorId) => ({ predecessorId, successorId: taskId })));
  });
  await logActivity(ctx, "task", taskId, "update", { dependencies: { from: before, to: wanted } });
}

/** Proposition de recalage : rien n'est modifié tant qu'elle n'est pas appliquée. */
export async function previewShifts(ctx: Ctx, projectId: string) {
  const { tasks: list, deps } = await getProjectPlanning(ctx, projectId);
  const titles = new Map(list.map((t) => [t.id, t.title]));
  return computeShifts(toPlanned(list), deps).map((s) => ({ ...s, title: titles.get(s.id)! }));
}

/** Applique le recalage pour les tâches validées par l'utilisateur. */
export async function applyShifts(ctx: Ctx, projectId: string): Promise<number> {
  const { tasks: list, deps } = await getProjectPlanning(ctx, projectId);
  const byId = new Map(list.map((t) => [t.id, t]));
  const shifts = computeShifts(toPlanned(list), deps);
  for (const s of shifts) {
    const t = byId.get(s.id)!;
    await updateTask(ctx, s.id, {
      startDate: s.to.start,
      // Une tâche sans échéance n'en reçoit pas ; le jour de travail prévu suit s'il devient trop tôt
      ...(t.dueDate ? { dueDate: s.to.end } : {}),
      ...(t.scheduledDate && t.scheduledDate < s.to.start ? { scheduledDate: s.to.start } : {}),
    });
  }
  return shifts.length;
}

/* ---------------- Matrice RACI ---------------- */

export type RaciRole = "R" | "A" | "C" | "I";
export type RaciCell = { taskId: string; stakeholderId: string; role: RaciRole };

export async function listRaci(ctx: Ctx, projectId: string): Promise<RaciCell[]> {
  return ctx.db
    .select({ taskId: raciAssignments.taskId, stakeholderId: raciAssignments.stakeholderId, role: raciAssignments.role })
    .from(raciAssignments)
    .innerJoin(tasks, eq(tasks.id, raciAssignments.taskId))
    .innerJoin(stakeholders, eq(stakeholders.id, raciAssignments.stakeholderId))
    .where(
      and(eq(tasks.projectId, projectId), eq(tasks.userId, ctx.userId), isNull(tasks.deletedAt), eq(stakeholders.projectId, projectId), isNull(stakeholders.deletedAt)),
    );
}

export async function setRaci(ctx: Ctx, taskId: string, stakeholderId: string, role: RaciRole | null): Promise<void> {
  const task = await getTask(ctx, taskId);
  const person = await ctx.db.query.stakeholders.findFirst({
    where: and(eq(stakeholders.id, stakeholderId), eq(stakeholders.userId, ctx.userId), isNull(stakeholders.deletedAt)),
  });
  if (!person || person.projectId !== task.projectId) throw new NotFoundError("Partie prenante");
  if (role === null) {
    await ctx.db.delete(raciAssignments).where(and(eq(raciAssignments.taskId, taskId), eq(raciAssignments.stakeholderId, stakeholderId)));
    return;
  }
  const r = raciRoleEnum.parse(role);
  await ctx.db
    .insert(raciAssignments)
    .values({ taskId, stakeholderId, role: r })
    .onConflictDoUpdate({ target: [raciAssignments.taskId, raciAssignments.stakeholderId], set: { role: r } });
}
