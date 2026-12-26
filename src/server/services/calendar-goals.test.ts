import { beforeAll, describe, expect, it } from "vitest";
import { createMigratedDb, type Database } from "../db/client";
import { user } from "../db/schema";
import type { Ctx } from "../context";
import { addDays, dayIn, startOfDayUtc } from "@/lib/dates";
import { createTask, getTask, setTaskDone } from "./tasks";
import { createProject } from "./projects";
import { createEvent, deleteEvent, listEventsBetween, restoreEvent, setOccurrenceExcluded, updateEvent } from "./events";
import { getCalendar } from "./calendar";
import { addStep, createGoal, deleteGoal, deleteStep, listActiveGoals, listGoals, restoreGoal, updateGoal, updateStep } from "./goals";
import { createHabit, getHabitTracking, listArchivedHabits, listHabitsForDay, setHabitArchived, setHabitDone, updateHabit } from "./habits";
import { buildPlan } from "./planner";

let db: Database, ctx: Ctx, other: Ctx;
const tz = "Europe/Paris";
const at = (d: string) => startOfDayUtc(d, tz);
const between = (from: string, to: string, c = ctx) => listEventsBetween(c, at(from), at(to));

beforeAll(async () => {
  db = await createMigratedDb({ dataDir: "memory" });
  await db.insert(user).values([
    { id: "u1", name: "Lukas", email: "l@example.com" },
    { id: "u2", name: "Autre", email: "o@example.com" },
  ]);
  ctx = { db, userId: "u1", tz };
  other = { db, userId: "u2", tz };
});

describe("calendrier", () => {
  it("crée à l'heure locale, modifie, supprime et restaure", async () => {
    const e = await createEvent(ctx, { title: "Dentiste", date: "2027-01-12", startTime: "14:30", endTime: "15:15", location: "Lyon" });
    expect(e.startAt.toISOString()).toBe("2027-01-12T13:30:00.000Z");
    await updateEvent(ctx, e.id, { title: "Dentiste", date: "2027-01-13", startTime: "23:00", endTime: "01:00" });
    const [moved] = await between("2027-01-13", "2027-01-14");
    expect(moved.endAt.toISOString()).toBe("2027-01-14T00:00:00.000Z");
    await deleteEvent(ctx, e.id);
    expect(await between("2027-01-13", "2027-01-14")).toHaveLength(0);
    await restoreEvent(ctx, e.id);
    expect(await between("2027-01-13", "2027-01-14")).toHaveLength(1);
  });

  it("refuse les saisies incohérentes", async () => {
    await expect(createEvent(ctx, { title: "x", date: "2027-01-12" })).rejects.toThrow(/heure/);
    await expect(createEvent(ctx, { title: "x", date: "2027-01-12", startTime: "10:00", endTime: "10:00" })).rejects.toThrow(/fin/);
    await expect(createEvent(ctx, { title: "x", date: "2027-01-12", allDay: true, endDate: "2027-01-10" })).rejects.toThrow(/dernier jour/);
    await expect(createEvent(ctx, { title: "x", date: "2027-01-12", allDay: true, recurrence: "n'importe quoi" })).rejects.toThrow(/Répétition/);
  });

  it("garde l'heure locale d'une série au changement d'heure et retire une seule date", async () => {
    const e = await createEvent(ctx, { title: "Cours", date: "2027-03-22", startTime: "09:00", endTime: "10:00", recurrence: "FREQ=WEEKLY" });
    const list = async () => (await between("2027-03-20", "2027-04-10")).map((x) => x.startAt.toISOString());
    expect(await list()).toEqual(["2027-03-22T08:00:00.000Z", "2027-03-29T07:00:00.000Z", "2027-04-05T07:00:00.000Z"]);
    await setOccurrenceExcluded(ctx, e.id, "2027-03-29", true);
    expect(await list()).toHaveLength(2);
    // Modifier la série conserve la date retirée
    await updateEvent(ctx, e.id, { title: "Cours", date: "2027-03-22", startTime: "09:00", endTime: "10:00", recurrence: "FREQ=WEEKLY", until: "2027-04-01" });
    expect(await list()).toHaveLength(1);
    await setOccurrenceExcluded(ctx, e.id, "2027-03-29", false);
    expect(await list()).toHaveLength(2);
  });

  it("réserve un créneau : la tâche est planifiée et comptée une seule fois", async () => {
    const today = dayIn(tz);
    const day = addDays(today, 1);
    const p = await createProject(ctx, { name: "HAKI" });
    const t = await createTask(ctx, { title: "Écrire le règlement", projectId: p.id, estimateMinutes: 90 });
    expect((await getCalendar(ctx, today, day)).toPlace.map((x) => x.id)).toContain(t.id);
    const e = await createEvent(ctx, { title: t.title, kind: "time_block", taskId: t.id, date: day, startTime: "09:00", endTime: "10:30" });
    expect(e.projectId).toBe(p.id);
    expect((await getTask(ctx, t.id)).scheduledDate).toBe(day);
    const cal = await getCalendar(ctx, today, day);
    expect(cal.toPlace.map((x) => x.id)).not.toContain(t.id);
    expect(cal.items.filter((i) => i.task?.id === t.id)).toHaveLength(0);
    expect(cal.events.map((x) => x.taskTitle)).toContain(t.title);
    await expect(buildPlan(ctx)).resolves.toBeDefined();
    await setTaskDone(ctx, t.id, true);
  });

  it("montre les échéances des projets, objectifs et tâches", async () => {
    await createProject(ctx, { name: "Mémoire", dueDate: "2027-05-10" });
    await createGoal(ctx, { title: "Avoir mon diplôme", dueDate: "2027-05-11" });
    await createTask(ctx, { title: "Rendre le dossier", dueDate: "2027-05-12", scheduledDate: "2027-05-09" });
    const { items } = await getCalendar(ctx, "2027-05-08", "2027-05-14");
    expect(items.map((i) => i.kind).sort()).toEqual(["due", "goal", "planned", "project"]);
  });

  it("cloisonne par utilisateur", async () => {
    const e = await createEvent(ctx, { title: "Privé", date: "2027-06-01", allDay: true });
    const t = await createTask(ctx, { title: "Privée" });
    expect(await between("2027-06-01", "2027-06-02", other)).toHaveLength(0);
    await expect(deleteEvent(other, e.id)).rejects.toThrow(/introuvable/);
    await expect(createEvent(other, { title: "x", date: "2027-06-01", allDay: true, taskId: t.id })).rejects.toThrow(/introuvable/);
  });
});

describe("objectifs", () => {
  it("progresse avec les étapes et vaut 100 % une fois atteint", async () => {
    const g = await createGoal(ctx, { title: "Parler anglais couramment", horizon: "long" }, ["Passer le TOEIC", " ", "Tenir une conversation"]);
    const find = async () => (await listGoals(ctx)).find((x) => x.id === g.id)!;
    let cur = await find();
    expect(cur.stepList.map((s) => s.title)).toEqual(["Passer le TOEIC", "Tenir une conversation"]);
    await updateStep(ctx, cur.stepList[0].id, { done: true });
    cur = await find();
    expect(cur.progress).toBe(50);
    expect(cur.stepList[0].completedAt).not.toBeNull();
    const s = await addStep(ctx, g.id, { title: "Lire un livre" });
    expect(s.position).toBe(2);
    await deleteStep(ctx, s.id);
    // Modifier un champ ne réinitialise pas les autres
    await updateGoal(ctx, g.id, { title: "Parler anglais" });
    expect((await find()).horizon).toBe("long");
    await updateGoal(ctx, g.id, { status: "achieved" });
    expect((await find()).progress).toBe(100);
    expect((await listActiveGoals(ctx)).map((x) => x.id)).not.toContain(g.id);
    await expect(updateStep(other, cur.stepList[0].id, { done: false })).rejects.toThrow(/introuvable/);
    await deleteGoal(ctx, g.id);
    expect(await find()).toBeUndefined();
    await restoreGoal(ctx, g.id);
    expect((await find()).steps).toBe(2);
  });
});

describe("habitudes", () => {
  it("crée, coche un jour passé, calcule les statistiques, arrête et reprend", async () => {
    const today = dayIn(tz);
    const h = await createHabit(ctx, { name: "Lecture", icon: "book-open" });
    await setHabitDone(ctx, h.id, true, today);
    await setHabitDone(ctx, h.id, true, addDays(today, -1));
    await setHabitDone(ctx, h.id, true, addDays(today, -3));
    await expect(setHabitDone(ctx, h.id, true, addDays(today, 1))).rejects.toThrow(/à venir/);
    const { rows, weeks } = await getHabitTracking(ctx, addDays(today, -6), today);
    expect(rows[0]).toMatchObject({ current: 2, best: 2, rate30: 75, periodCount: 1 });
    expect(rows[0].days).toHaveLength(3);
    expect(weeks).toHaveLength(12);
    expect(weeks[0].rate).toBeNull();
    const u = await updateHabit(ctx, h.id, { name: "Lire", frequency: "weekly", target: 4 });
    expect(u.target).toBe(4);
    await expect(updateHabit(ctx, h.id, { name: "Lire", frequency: "weekly", target: 9 })).rejects.toThrow(/maximum/);
    await setHabitArchived(ctx, h.id, true);
    expect(await listHabitsForDay(ctx)).toHaveLength(0);
    expect(await listArchivedHabits(ctx)).toHaveLength(1);
    await setHabitArchived(ctx, h.id, false);
    expect((await getHabitTracking(ctx, today, today)).rows[0].days).toHaveLength(1);
    await expect(setHabitArchived(other, h.id, true)).rejects.toThrow(/introuvable/);
  });
});
