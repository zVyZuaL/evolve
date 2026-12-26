import { and, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { budgetItems, milestones, projectCharters, projectLogs, projectRisks, tasks, timeEntries } from "../db/schema";
import type { Ctx } from "../context";
import { charterSchema, type CharterInput } from "../validation";
import { addDays, dayIn, formatDayLong, formatDayShort, formatMinutes, startOfDayUtc } from "@/lib/dates";
import { budgetTotals, formatMoney, isActiveRisk, projectHealth, type HealthLevel } from "@/lib/pilotage";
import { PROJECT_LOG_KIND, PROJECT_STATUS } from "@/config/labels";
import { logActivity } from "./activity";
import { assertProject } from "./project-items";
import { getProject, listProjectsWithProgress, type Project, type ProjectWithProgress } from "./projects";
import { listTasks } from "./tasks";

export type Charter = typeof projectCharters.$inferSelect;

export async function getCharter(ctx: Ctx, projectId: string): Promise<Charter | null> {
  const row = await ctx.db.query.projectCharters.findFirst({
    where: and(eq(projectCharters.projectId, projectId), eq(projectCharters.userId, ctx.userId)),
  });
  return row ?? null;
}

export async function saveCharter(ctx: Ctx, projectId: string, input: CharterInput): Promise<void> {
  const parsed = charterSchema.parse(input);
  await assertProject(ctx, projectId);
  const patch = Object.fromEntries(Object.entries(parsed).map(([k, v]) => [k, v === "" ? null : v]));
  if (!Object.keys(patch).length) return;
  await ctx.db
    .insert(projectCharters)
    .values({ ...patch, projectId, userId: ctx.userId })
    .onConflictDoUpdate({ target: projectCharters.projectId, set: { ...patch, updatedAt: new Date() } });
  await logActivity(ctx, "project", projectId, "update", "budgetCents" in patch ? { budgetCents: patch.budgetCents } : { charter: true });
}

export type ProjectOverview = {
  health: { level: HealthLevel; reasons: string[] };
  nextMilestone: { title: string; dueDate: string } | null;
  milestonesDone: number;
  milestonesTotal: number;
  activeRisks: number;
  topRiskScore: number;
  budgetCents: number | null;
  spentCents: number;
  forecastCents: number;
  openIssues: number;
  loggedMinutes: number;
};

/** Indicateurs de pilotage de plusieurs projets, en une requête par registre. */
export async function getOverviews(ctx: Ctx, projects: ProjectWithProgress[], today: string): Promise<Map<string, ProjectOverview>> {
  const ids = projects.map((p) => p.id);
  if (!ids.length) return new Map();
  const [ms, risks, budget, logs, charters, time] = await Promise.all([
    ctx.db.select().from(milestones).where(and(inArray(milestones.projectId, ids), eq(milestones.userId, ctx.userId), isNull(milestones.deletedAt))),
    ctx.db.select().from(projectRisks).where(and(inArray(projectRisks.projectId, ids), eq(projectRisks.userId, ctx.userId), isNull(projectRisks.deletedAt))),
    ctx.db.select().from(budgetItems).where(and(inArray(budgetItems.projectId, ids), eq(budgetItems.userId, ctx.userId), isNull(budgetItems.deletedAt))),
    ctx.db
      .select({ projectId: projectLogs.projectId })
      .from(projectLogs)
      .where(and(inArray(projectLogs.projectId, ids), eq(projectLogs.userId, ctx.userId), isNull(projectLogs.deletedAt), eq(projectLogs.kind, "issue"), eq(projectLogs.closed, false))),
    ctx.db
      .select({ projectId: projectCharters.projectId, budgetCents: projectCharters.budgetCents })
      .from(projectCharters)
      .where(and(inArray(projectCharters.projectId, ids), eq(projectCharters.userId, ctx.userId))),
    ctx.db
      .select({ projectId: timeEntries.projectId, minutes: sql<number>`sum(${timeEntries.minutes})`.mapWith(Number) })
      .from(timeEntries)
      .where(and(inArray(timeEntries.projectId, ids), eq(timeEntries.userId, ctx.userId), isNull(timeEntries.deletedAt)))
      .groupBy(timeEntries.projectId),
  ]);
  return new Map(
    projects.map((p) => {
      const mine = <T extends { projectId: string }>(rows: T[]) => rows.filter((r) => r.projectId === p.id);
      const jalons = mine(ms).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      const active = mine(risks).filter((r) => isActiveRisk(r.status));
      const topRiskScore = Math.max(0, ...active.map((r) => r.probability * r.impact));
      const { expense } = budgetTotals(mine(budget));
      const budgetCents = charters.find((c) => c.projectId === p.id)?.budgetCents ?? null;
      const openIssues = mine(logs).length;
      const next = jalons.find((m) => !m.done);
      return [
        p.id,
        {
          health: projectHealth({
            done: p.status === "done",
            projectOverdue: p.dueDate !== null && p.dueDate < today,
            overdueTasks: p.overdueTasks,
            lateMilestones: jalons.filter((m) => !m.done && m.dueDate < today).length,
            topRiskScore,
            budgetCents,
            forecastCents: expense.forecast,
            openIssues,
          }),
          nextMilestone: next ? { title: next.title, dueDate: next.dueDate } : null,
          milestonesDone: jalons.filter((m) => m.done).length,
          milestonesTotal: jalons.length,
          activeRisks: active.length,
          topRiskScore,
          budgetCents,
          spentCents: expense.actual,
          forecastCents: expense.forecast,
          openIssues,
          loggedMinutes: time.find((t) => t.projectId === p.id)?.minutes ?? 0,
        },
      ];
    }),
  );
}

export async function getPortfolio(ctx: Ctx, opts: { category?: Project["category"]; today?: string } = {}) {
  const today = opts.today ?? dayIn(ctx.tz);
  const projects = await listProjectsWithProgress(ctx, { category: opts.category, today });
  const overviews = await getOverviews(ctx, projects, today);
  return projects.map((p) => ({ ...p, overview: overviews.get(p.id)! }));
}
export type PortfolioRow = Awaited<ReturnType<typeof getPortfolio>>[number];

const HEALTH_TEXT: Record<HealthLevel, string> = { good: "Sur la bonne voie", watch: "À surveiller", critical: "En difficulté" };

/** Rapport d'avancement en texte, construit uniquement à partir des données du projet. */
export async function buildStatusReport(ctx: Ctx, projectId: string, today = dayIn(ctx.tz)): Promise<string> {
  const project = await getProject(ctx, projectId, today);
  const o = (await getOverviews(ctx, [project], today)).get(projectId)!;
  const since = addDays(today, -7);
  const soon = addDays(today, 14);
  const [allTasks, jalons, risks, logs] = await Promise.all([
    listTasks(ctx, { project: projectId, today }),
    ctx.db.select().from(milestones).where(and(eq(milestones.projectId, projectId), eq(milestones.userId, ctx.userId), isNull(milestones.deletedAt))).orderBy(milestones.dueDate),
    ctx.db.select().from(projectRisks).where(and(eq(projectRisks.projectId, projectId), eq(projectRisks.userId, ctx.userId), isNull(projectRisks.deletedAt))),
    ctx.db
      .select()
      .from(projectLogs)
      .where(and(eq(projectLogs.projectId, projectId), eq(projectLogs.userId, ctx.userId), isNull(projectLogs.deletedAt), gte(projectLogs.date, since)))
      .orderBy(desc(projectLogs.date)),
  ]);
  const open = allTasks.filter((t) => t.status === "todo" || t.status === "in_progress");
  const done = allTasks.filter((t) => t.status === "done" && t.completedAt && t.completedAt >= startOfDayUtc(since, ctx.tz));
  const late = open.filter((t) => t.dueDate && t.dueDate < today);
  const next = open.filter((t) => {
    const d = t.dueDate ?? t.scheduledDate;
    return d && d >= today && d <= soon;
  });
  const active = risks.filter((r) => isActiveRisk(r.status)).sort((a, b) => b.probability * b.impact - a.probability * a.impact);
  const section = (title: string, lines: string[]) => (lines.length ? [``, title, ...lines.map((l) => `- ${l}`)] : []);

  return [
    `Rapport d'avancement : ${project.name}`,
    `Le ${formatDayLong(today)} ${today.slice(0, 4)}`,
    ``,
    `État : ${HEALTH_TEXT[o.health.level]} (${o.health.reasons.join(", ").toLowerCase()})`,
    `Statut : ${PROJECT_STATUS[project.status]}`,
    `Avancement : ${project.progress} % (${project.doneTasks} tâches terminées sur ${project.totalTasks})`,
    ...(project.dueDate ? [`Échéance : ${formatDayLong(project.dueDate)} ${project.dueDate.slice(0, 4)}`] : []),
    ...(o.budgetCents !== null || o.forecastCents ? [`Budget : ${formatMoney(o.spentCents)} dépensés, ${formatMoney(o.forecastCents)} prévus au final${o.budgetCents !== null ? `, enveloppe de ${formatMoney(o.budgetCents)}` : ""}`] : []),
    ...(o.loggedMinutes ? [`Temps passé : ${formatMinutes(o.loggedMinutes)}`] : []),
    ...section("Réalisé ces 7 derniers jours", done.map((t) => t.title)),
    ...section("À venir sous 14 jours", next.map((t) => `${t.title} (${formatDayShort((t.dueDate ?? t.scheduledDate)!)})`)),
    ...section("En retard", late.map((t) => `${t.title} (prévu le ${formatDayShort(t.dueDate!)})`)),
    ...section("Jalons", jalons.map((m) => `${m.title} : ${m.done ? "atteint" : m.dueDate < today ? `en retard, prévu le ${formatDayShort(m.dueDate)}` : `prévu le ${formatDayShort(m.dueDate)}`}`)),
    ...section("Principaux risques", active.slice(0, 5).map((r) => `${r.title} (criticité ${r.probability * r.impact}/25)${r.mitigation ? ` : ${r.mitigation}` : ""}`)),
    ...section("Décisions et faits marquants", logs.map((l) => `${PROJECT_LOG_KIND[l.kind].label} : ${l.title}`)),
  ].join("\n");
}

/** Temps passé, par tâche et sur les 7 derniers jours. */
export async function getTimeSummary(ctx: Ctx, projectId: string, today: string) {
  await assertProject(ctx, projectId);
  const entries = await ctx.db
    .select({ entry: timeEntries, taskTitle: tasks.title })
    .from(timeEntries)
    .leftJoin(tasks, eq(tasks.id, timeEntries.taskId))
    .where(and(eq(timeEntries.projectId, projectId), eq(timeEntries.userId, ctx.userId), isNull(timeEntries.deletedAt)))
    .orderBy(desc(timeEntries.date), desc(timeEntries.createdAt));
  const from = addDays(today, -6);
  const byTask = new Map<string, number>();
  for (const { entry } of entries) if (entry.taskId) byTask.set(entry.taskId, (byTask.get(entry.taskId) ?? 0) + entry.minutes);
  return {
    entries: entries.map((e) => ({ ...e.entry, taskTitle: e.taskTitle })),
    total: entries.reduce((s, e) => s + e.entry.minutes, 0),
    lastWeek: entries.filter((e) => e.entry.date >= from && e.entry.date <= today).reduce((s, e) => s + e.entry.minutes, 0),
    byTask,
  };
}
