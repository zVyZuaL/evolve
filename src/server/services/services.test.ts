import { beforeAll, describe, expect, it } from "vitest";
import { createMigratedDb, type Database } from "../db/client";
import { user, activityLog, tasks as tasksTable } from "../db/schema";
import type { Ctx } from "../context";
import { seedNewUser, STARTER_PROJECTS, STARTER_HABITS } from "./seed";
import { createTask, setTaskDone, setFocus, deleteTask, restoreTask, updateTask, listTasks, rescheduleTask } from "./tasks";
import { setHabitDone, listHabitsForDay } from "./habits";
import { createNote, deleteNote, listNotes } from "./notes";
import { listProjectsWithProgress } from "./projects";
import { getDashboard } from "./dashboard";
import { and, eq } from "drizzle-orm";

let db: Database;
let ctx: Ctx;
let other: Ctx;
const TODAY = "2026-12-21";
const NOW = new Date("2026-12-21T10:00:00Z");

beforeAll(async () => {
  db = await createMigratedDb({ dataDir: "memory" });
  await db.insert(user).values([
    { id: "u1", name: "Lukas", email: "l@example.com" },
    { id: "u2", name: "Autre", email: "o@example.com" },
  ]);
  ctx = { db, userId: "u1", tz: "Europe/Brussels" };
  other = { db, userId: "u2", tz: "Europe/Brussels" };
  await seedNewUser(db, "u1");
  await seedNewUser(db, "u1"); // idempotent
});

describe("seed", () => {
  it("crée les projets et habitudes de départ une seule fois", async () => {
    const p = await listProjectsWithProgress(ctx);
    expect(p.map((x) => x.name)).toEqual(STARTER_PROJECTS.map((x) => x.name));
    const h = await listHabitsForDay(ctx, TODAY);
    expect(h).toHaveLength(STARTER_HABITS.length);
  });
});

describe("tâches", () => {
  it("valide les entrées", async () => {
    await expect(createTask(ctx, { title: "   " })).rejects.toThrow();
  });

  it("calcule la progression des projets", async () => {
    const [haki] = await listProjectsWithProgress(ctx);
    const a = await createTask(ctx, { title: "Contacter sponsor 1", projectId: haki.id });
    await createTask(ctx, { title: "Contacter sponsor 2", projectId: haki.id });
    await setTaskDone(ctx, a.id, true);
    const [after] = await listProjectsWithProgress(ctx);
    expect(after.totalTasks).toBe(2);
    expect(after.progress).toBe(50);
  });

  it("refuse d'associer le projet d'un autre utilisateur", async () => {
    const [haki] = await listProjectsWithProgress(ctx);
    await expect(createTask(other, { title: "x", projectId: haki.id })).rejects.toThrow(/Projet introuvable/);
  });

  it("cloisonne les données par utilisateur", async () => {
    const t = await createTask(ctx, { title: "privée" });
    await expect(updateTask(other, t.id, { title: "piratée" })).rejects.toThrow(/introuvable/);
    expect((await listTasks(other)).length).toBe(0);
  });

  it("crée la prochaine occurrence d'une tâche répétitive, sans doublon", async () => {
    const t = await createTask(ctx, { title: "Séance de sport", dueDate: TODAY, recurrence: "FREQ=WEEKLY;BYDAY=MO,TH" });
    const { next } = await setTaskDone(ctx, t.id, true);
    expect(next?.dueDate).toBe("2026-12-24");
    await setTaskDone(ctx, t.id, false);
    const again = await setTaskDone(ctx, t.id, true);
    expect(again.next).toBeUndefined();
  });

  it("limite les priorités du jour à 3 et recompacte les rangs", async () => {
    const ids = [];
    for (const n of [1, 2, 3, 4]) ids.push((await createTask(ctx, { title: `P${n}` })).id);
    for (const id of ids.slice(0, 3)) await setFocus(ctx, id, true, TODAY);
    await expect(setFocus(ctx, ids[3], true, TODAY)).rejects.toThrow(/3 priorités/);
    await setFocus(ctx, ids[0], false, TODAY);
    const rows = await db.select().from(tasksTable).where(and(eq(tasksTable.focusDate, TODAY)));
    expect(rows.map((r) => r.focusRank).sort()).toEqual([1, 2]);
  });

  it("supprime en douceur, restaure et historise", async () => {
    const t = await createTask(ctx, { title: "À supprimer" });
    await deleteTask(ctx, t.id);
    expect((await listTasks(ctx)).find((x) => x.id === t.id)).toBeUndefined();
    await restoreTask(ctx, t.id);
    expect((await listTasks(ctx)).find((x) => x.id === t.id)).toBeDefined();
    const log = await db.select().from(activityLog).where(eq(activityLog.entityId, t.id));
    expect(log.map((l) => l.action)).toEqual(["create", "delete", "restore"]);
  });

  it("enregistre le détail des modifications", async () => {
    const t = await createTask(ctx, { title: "Avant", priority: "low" });
    await updateTask(ctx, t.id, { title: "Après", priority: "low" });
    const [, upd] = await db.select().from(activityLog).where(eq(activityLog.entityId, t.id));
    expect(upd.changes).toEqual({ title: { from: "Avant", to: "Après" } });
  });

  it("reporte une tâche à une autre date", async () => {
    const t = await createTask(ctx, { title: "Reporter" });
    const r = await rescheduleTask(ctx, t.id, "2026-12-28");
    expect(r.scheduledDate).toBe("2026-12-28");
    await expect(rescheduleTask(ctx, t.id, "28/12")).rejects.toThrow();
  });
});

describe("habitudes", () => {
  it("coche, décoche et calcule la série", async () => {
    const [sport] = await listHabitsForDay(ctx, TODAY);
    await setHabitDone(ctx, sport.id, true, "2026-12-19");
    await setHabitDone(ctx, sport.id, true, "2026-12-20");
    let [s] = await listHabitsForDay(ctx, TODAY);
    expect(s.doneToday).toBe(false);
    expect(s.streak).toBe(2);
    await setHabitDone(ctx, sport.id, true, TODAY);
    await setHabitDone(ctx, sport.id, true, TODAY); // pas de doublon
    [s] = await listHabitsForDay(ctx, TODAY);
    expect(s.streak).toBe(3);
    expect(s.last7.slice(-3)).toEqual([true, true, true]);
    await setHabitDone(ctx, sport.id, false, TODAY);
    [s] = await listHabitsForDay(ctx, TODAY);
    expect(s.doneToday).toBe(false);
  });
});

describe("notes rapides", () => {
  it("crée, liste et supprime", async () => {
    const n = await createNote(ctx, { content: "Appeler le club", kind: "quick" });
    expect((await listNotes(ctx, { kind: "quick" }))[0].id).toBe(n.id);
    await deleteNote(ctx, n.id);
    expect(await listNotes(ctx, { kind: "quick" })).toHaveLength(0);
    await expect(deleteNote(other, n.id)).rejects.toThrow();
  });
});

describe("dashboard", () => {
  it("agrège la journée, les échéances et la productivité", async () => {
    const urgent = await createTask(ctx, { title: "Dossier en retard", dueDate: "2026-12-18", priority: "urgent" });
    await createTask(ctx, { title: "Plus tard", dueDate: "2027-03-01" });
    const d = await getDashboard(ctx, { now: NOW });
    expect(d.today).toBe(TODAY);
    expect(d.focus.map((t) => t.title)).toEqual(["P2", "P3"]);
    expect(d.todayTasks.map((t) => t.title)).toContain("Dossier en retard");
    expect(d.deadlines.find((x) => x.id === urgent.id)?.overdue).toBe(true);
    expect(d.deadlines.find((x) => x.title === "Plus tard")).toBeUndefined();
    expect(d.suggestions[0].priority).toBe("urgent");
    expect(d.productivity.perDay).toHaveLength(7);
    expect(d.productivity.score).not.toBeNull();
  });
});

import { createProject, updateProject, moveProject, deleteProject, restoreProject, getProject, getProjectActivity } from "./projects";
import { listTasks as listTasksView } from "./tasks";
import { buildPlan, applyPlan } from "./planner";

describe("projets", () => {
  it("crée, modifie, déplace dans le Kanban, supprime et restaure", async () => {
    const p = await createProject(ctx, { name: "Compétition HAKI", category: "entrepreneurial", startDate: "2026-12-01", dueDate: "2027-02-15" });
    await expect(createProject(ctx, { name: "x", startDate: "2027-01-02", dueDate: "2027-01-01" })).rejects.toThrow(/après/);
    await updateProject(ctx, p.id, { priority: "urgent" });
    await moveProject(ctx, p.id, "in_progress", 0);
    const moved = await getProject(ctx, p.id);
    expect(moved.status).toBe("in_progress");
    expect(moved.position).toBe(0);
    await deleteProject(ctx, p.id);
    await expect(getProject(ctx, p.id)).rejects.toThrow(/introuvable/);
    await restoreProject(ctx, p.id);
    const log = await getProjectActivity(ctx, p.id);
    expect(log.map((l) => l.action)).toEqual(expect.arrayContaining(["create", "update", "delete", "restore"]));
    await expect(updateProject(other, p.id, { name: "pirate" })).rejects.toThrow(/introuvable/);
  });
});

describe("vues des tâches", () => {
  it("filtre par vue, recherche et projet", async () => {
    await createTask(ctx, { title: "Vue retard", dueDate: "2026-12-10" });
    await createTask(ctx, { title: "Vue semaine", scheduledDate: "2026-12-24" });
    await createTask(ctx, { title: "Vue sans date" });
    const today = { today: TODAY };
    expect((await listTasksView(ctx, { ...today, view: "overdue" })).map((t) => t.title)).toContain("Vue retard");
    expect((await listTasksView(ctx, { ...today, view: "week" })).map((t) => t.title)).toContain("Vue semaine");
    expect((await listTasksView(ctx, { ...today, view: "nodate" })).map((t) => t.title)).toContain("Vue sans date");
    expect((await listTasksView(ctx, { ...today, view: "upcoming" })).map((t) => t.title)).not.toContain("Vue retard");
    expect((await listTasksView(ctx, { q: "SEMAINE" })).map((t) => t.title)).toEqual(["Vue semaine"]);
    expect((await listTasksView(ctx, { q: "100%" }))).toEqual([]);
  });
});

describe("planificateur", () => {
  it("propose un plan sans rien modifier, puis l'applique", async () => {
    const plan = await buildPlan(ctx, { today: TODAY, days: 7 });
    const assignments = plan.days.flatMap((d) => d.tasks.map((t) => ({ taskId: t.id, date: d.date })));
    expect(assignments.length).toBeGreaterThan(0);
    const before = await listTasksView(ctx, { today: TODAY, view: "nodate" });
    expect(before.length).toBeGreaterThan(0);
    await applyPlan(ctx, assignments);
    const planned = new Set(assignments.map((a) => a.taskId));
    const after = await listTasksView(ctx, { today: TODAY, view: "nodate" });
    expect(after.filter((t) => planned.has(t.id))).toHaveLength(0);
  });
});
