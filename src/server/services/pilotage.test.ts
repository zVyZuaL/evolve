import { beforeAll, describe, expect, it } from "vitest";
import { createMigratedDb } from "../db/client";
import { user } from "../db/schema";
import type { Ctx } from "../context";
import { seedNewUser } from "./seed";
import { createTask, deleteTask, getTask, rescheduleTask, updateTask } from "./tasks";
import { createProject, getProject, getProjectActivity, listProjectsWithProgress } from "./projects";
import { createItem, deleteItem, listItems, restoreItem, updateItem } from "./project-items";
import { applyShifts, getProjectPlanning, listRaci, previewShifts, setRaci, setTaskPlanning } from "./project-planning";
import { buildStatusReport, getCharter, getOverviews, getPortfolio, getTimeSummary, saveCharter } from "./pilotage";
import { getDashboard } from "./dashboard";

let ctx: Ctx;
let other: Ctx;
let projectId: string;
const TODAY = "2026-12-21";

beforeAll(async () => {
  const db = await createMigratedDb({ dataDir: "memory" });
  await db.insert(user).values([
    { id: "u1", name: "Lukas", email: "l@example.com" },
    { id: "u2", name: "Autre", email: "o@example.com" },
  ]);
  ctx = { db, userId: "u1", tz: "Europe/Brussels" };
  other = { db, userId: "u2", tz: "Europe/Brussels" };
  await seedNewUser(db, "u1");
  await seedNewUser(db, "u2");
  projectId = (await createProject(ctx, { name: "Compétition" })).id;
});

describe("modification partielle d'une tâche", () => {
  it("ne réinitialise ni la priorité ni le statut", async () => {
    const t = await createTask(ctx, { title: "Urgente", priority: "urgent", status: "in_progress" });
    const moved = await rescheduleTask(ctx, t.id, "2026-12-23");
    expect(moved).toMatchObject({ priority: "urgent", status: "in_progress", scheduledDate: "2026-12-23" });
  });

  it("garde un début cohérent quand l'échéance est avancée", async () => {
    const t = await createTask(ctx, { title: "Dates", startDate: "2027-01-10", dueDate: "2027-01-12" });
    expect(await updateTask(ctx, t.id, { dueDate: "2027-01-05" })).toMatchObject({ startDate: "2027-01-03", dueDate: "2027-01-05" });
    await expect(updateTask(ctx, t.id, { startDate: "2027-02-01" })).rejects.toThrow(/échéance/);
  });
});

describe("registres", () => {
  it("crée, modifie sans écraser, supprime et restaure", async () => {
    const r = await createItem(ctx, "risk", projectId, { title: "Pluie", probability: 5, impact: 4, status: "mitigating" });
    const u = await updateItem(ctx, "risk", r.id, { title: "Forte pluie" });
    expect(u).toMatchObject({ title: "Forte pluie", probability: 5, impact: 4, status: "mitigating" });
    await deleteItem(ctx, "risk", r.id);
    expect(await listItems(ctx, "risk", projectId)).toHaveLength(0);
    await restoreItem(ctx, "risk", r.id);
    expect(await listItems(ctx, "risk", projectId)).toHaveLength(1);
    const labels = (await getProjectActivity(ctx, projectId)).filter((a) => a.entityType === "risk");
    expect(labels).toHaveLength(4);
    expect(labels[0].label).toBe("Forte pluie");
  });

  it("valide les valeurs", async () => {
    await expect(createItem(ctx, "risk", projectId, { title: "x", probability: 6 })).rejects.toThrow();
    await expect(createItem(ctx, "budget", projectId, { label: "x", plannedCents: -1 })).rejects.toThrow();
    await expect(createItem(ctx, "time", projectId, { date: TODAY, minutes: 0 })).rejects.toThrow();
  });

  it("cloisonne les données par utilisateur", async () => {
    const b = await createItem(ctx, "budget", projectId, { label: "Salle", plannedCents: 50_000 });
    await expect(listItems(other, "budget", projectId)).rejects.toThrow(/introuvable/);
    await expect(createItem(other, "budget", projectId, { label: "x" })).rejects.toThrow(/introuvable/);
    await expect(updateItem(other, "budget", b.id, { label: "x" })).rejects.toThrow(/introuvable/);
    await expect(deleteItem(other, "budget", b.id)).rejects.toThrow(/introuvable/);
    await expect(restoreItem(other, "budget", b.id)).rejects.toThrow(/introuvable/);
    await expect(saveCharter(other, projectId, { context: "x" })).rejects.toThrow(/introuvable/);
  });

  it("refuse une saisie de temps sur une tâche d'un autre projet", async () => {
    const [elsewhere] = await listProjectsWithProgress(ctx);
    const t = await createTask(ctx, { title: "Ailleurs", projectId: elsewhere.id });
    await expect(createItem(ctx, "time", projectId, { date: TODAY, minutes: 30, taskId: t.id })).rejects.toThrow(/Tâche introuvable/);
  });
});

describe("planning", () => {
  it("gère dépendances, boucles et recalage validé", async () => {
    const p = (await createProject(ctx, { name: "Planning" })).id;
    const a = await createTask(ctx, { title: "A", projectId: p, startDate: "2027-01-04", dueDate: "2027-01-08", priority: "urgent" });
    const b = await createTask(ctx, { title: "B", projectId: p, startDate: "2027-01-06", dueDate: "2027-01-07", priority: "high" });
    const c = await createTask(ctx, { title: "C", projectId: p, scheduledDate: "2027-01-08" });
    await setTaskPlanning(ctx, b.id, { startDate: b.startDate, dueDate: b.dueDate, predecessorIds: [a.id] });
    await setTaskPlanning(ctx, c.id, { predecessorIds: [b.id] });
    await expect(setTaskPlanning(ctx, a.id, { predecessorIds: [c.id] })).rejects.toThrow(/boucle/);

    expect((await getProjectPlanning(ctx, p)).conflicts).toHaveLength(1);
    expect(await previewShifts(ctx, p)).toHaveLength(2);
    expect((await getTask(ctx, b.id)).startDate).toBe("2027-01-06"); // l'aperçu ne modifie rien
    expect(await applyShifts(ctx, p)).toBe(2);
    expect(await getTask(ctx, b.id)).toMatchObject({ startDate: "2027-01-09", dueDate: "2027-01-10", priority: "high" });
    // C n'avait pas d'échéance : le recalage n'en invente pas
    expect(await getTask(ctx, c.id)).toMatchObject({ startDate: "2027-01-11", scheduledDate: "2027-01-11", dueDate: null });
    const after = await getProjectPlanning(ctx, p);
    expect(after.conflicts).toHaveLength(0);
    expect(after.tasks.every((t) => t.slack === 0)).toBe(true);

    await deleteTask(ctx, b.id);
    expect((await getProjectPlanning(ctx, p)).deps).toHaveLength(0);
  });

  it("n'accepte que les jalons et tâches du projet", async () => {
    const p = (await createProject(ctx, { name: "Jalons" })).id;
    const m = await createItem(ctx, "milestone", projectId, { title: "Ailleurs", dueDate: "2027-02-01" });
    const mine = await createItem(ctx, "milestone", p, { title: "Ici", dueDate: "2026-12-28" });
    const t = await createTask(ctx, { title: "T", projectId: p });
    const foreign = await createTask(ctx, { title: "F", projectId });
    await expect(setTaskPlanning(ctx, t.id, { milestoneId: m.id })).rejects.toThrow(/Jalon/);
    await expect(setTaskPlanning(ctx, t.id, { predecessorIds: [foreign.id] })).rejects.toThrow(/introuvable/);
    await setTaskPlanning(ctx, t.id, { milestoneId: mine.id });
    expect((await updateTask(ctx, t.id, { projectId })).milestoneId).toBeNull();
    const d = await getDashboard(ctx, { now: new Date("2026-12-21T10:00:00Z") });
    expect(d.deadlines.find((x) => x.type === "milestone")).toMatchObject({ title: "Ici", projectName: "Jalons" });
  });
});

describe("RACI", () => {
  it("attribue, remplace et retire un rôle", async () => {
    const t = await createTask(ctx, { title: "Affiche", projectId });
    const s = await createItem(ctx, "stakeholder", projectId, { name: "Sam" });
    await setRaci(ctx, t.id, s.id, "R");
    await setRaci(ctx, t.id, s.id, "A");
    expect(await listRaci(ctx, projectId)).toEqual([{ taskId: t.id, stakeholderId: s.id, role: "A" }]);
    await expect(setRaci(other, t.id, s.id, "R")).rejects.toThrow(/introuvable/);
    await setRaci(ctx, t.id, s.id, null);
    expect(await listRaci(ctx, projectId)).toEqual([]);
  });
});

describe("charte, santé et rapport", () => {
  it("enregistre la charte sans effacer l'enveloppe", async () => {
    await saveCharter(ctx, projectId, { budgetCents: 40_000 });
    await saveCharter(ctx, projectId, { context: "Relancer le club", threats: "" });
    expect(await getCharter(ctx, projectId)).toMatchObject({ budgetCents: 40_000, context: "Relancer le club", threats: null });
  });

  it("calcule la santé, le portefeuille et le rapport", async () => {
    // Risque 20/25 et 500 € prévus pour 400 € d'enveloppe (tests précédents)
    await createItem(ctx, "log", projectId, { title: "Salle confirmée", date: "2026-12-20" });
    await createItem(ctx, "time", projectId, { date: "2026-12-20", minutes: 90 });
    await createItem(ctx, "time", projectId, { date: "2026-12-01", minutes: 30 });
    const o = (await getOverviews(ctx, [await getProject(ctx, projectId)], TODAY)).get(projectId)!;
    expect(o.health.level).toBe("critical");
    expect(o.health.reasons).toEqual(["Risque critique non maîtrisé", "Dépassement de budget prévu"]);
    expect(o).toMatchObject({ activeRisks: 1, topRiskScore: 20, forecastCents: 50_000, loggedMinutes: 120 });
    expect(await getTimeSummary(ctx, projectId, TODAY)).toMatchObject({ total: 120, lastWeek: 90 });
    expect((await getPortfolio(ctx, { today: TODAY })).find((p) => p.id === projectId)!.overview.health.level).toBe("critical");
    const report = await buildStatusReport(ctx, projectId, TODAY);
    expect(report).toContain("Rapport d'avancement : Compétition");
    expect(report).toContain("Forte pluie (criticité 20/25)");
    expect(report).toContain("Décision : Salle confirmée");
    await expect(buildStatusReport(other, projectId, TODAY)).rejects.toThrow(/introuvable/);
  });
});
