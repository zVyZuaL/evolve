"use server";

import * as tasks from "@/server/services/tasks";
import * as planner from "@/server/services/planner";
import type { TaskCreateInput, TaskUpdateInput } from "@/server/validation";
import { addDays, dayIn } from "@/lib/dates";
import { listProjectsWithProgress } from "@/server/services/projects";
import { read, run } from "./run";

export async function createTaskAction(input: TaskCreateInput) {
  return run(async (ctx) => ({ id: (await tasks.createTask(ctx, input)).id }));
}

export async function updateTaskAction(id: string, input: TaskUpdateInput) {
  return run(async (ctx) => {
    await tasks.updateTask(ctx, id, input);
  });
}

export async function setTaskDoneAction(id: string, done: boolean) {
  return run(async (ctx) => {
    const r = await tasks.setTaskDone(ctx, id, done);
    return { nextDue: r.next?.dueDate ?? r.next?.scheduledDate ?? null };
  });
}

export async function setFocusAction(id: string, focused: boolean) {
  return run((ctx) => tasks.setFocus(ctx, id, focused));
}

/** Déplace une tâche à une date (null = sans date). Une échéance dépassée suit le report. */
export async function moveTaskToDateAction(id: string, date: string | null) {
  return run(async (ctx) => {
    await tasks.rescheduleTask(ctx, id, date);
    const t = await tasks.getTask(ctx, id);
    if (date && t.dueDate && t.dueDate < date && t.dueDate <= dayIn(ctx.tz)) await tasks.updateTask(ctx, id, { dueDate: date });
    if (t.focusDate && t.focusDate !== date) await tasks.setFocus(ctx, id, false);
  });
}

export async function postponeTaskAction(id: string) {
  return run(async (ctx) => {
    const tomorrow = addDays(dayIn(ctx.tz), 1);
    await tasks.rescheduleTask(ctx, id, tomorrow);
    const t = await tasks.getTask(ctx, id);
    if (t.dueDate && t.dueDate < tomorrow) await tasks.updateTask(ctx, id, { dueDate: tomorrow });
    if (t.focusDate) await tasks.setFocus(ctx, id, false);
  });
}

export async function deleteTaskAction(id: string) {
  return run((ctx) => tasks.deleteTask(ctx, id));
}

export async function restoreTaskAction(id: string) {
  return run((ctx) => tasks.restoreTask(ctx, id));
}

export async function getTaskHistoryAction(id: string) {
  return read((ctx) => tasks.getTaskActivity(ctx, id));
}

/** Données nécessaires à l'éditeur de tâche (projets actifs, catégories existantes). */
export async function getTaskEditorOptionsAction() {
  return read(async (ctx) => {
    const [projects, categories] = await Promise.all([listProjectsWithProgress(ctx), tasks.listTaskCategories(ctx)]);
    return { projects: projects.map((p) => ({ id: p.id, name: p.name, color: p.color })), categories, today: dayIn(ctx.tz) };
  });
}

export async function buildPlanAction(days = 7) {
  return read((ctx) => planner.buildPlan(ctx, { days }));
}

export async function applyPlanAction(assignments: { taskId: string; date: string }[]) {
  return run((ctx) => planner.applyPlan(ctx, assignments));
}
