"use server";

import * as events from "@/server/services/events";
import { getTask, listTasks } from "@/server/services/tasks";
import { listProjectsWithProgress } from "@/server/services/projects";
import type { EventInput } from "@/server/validation";
import { dayIn } from "@/lib/dates";
import { read, run } from "./run";

export async function createEventAction(input: EventInput) {
  return run(async (ctx) => ({ id: (await events.createEvent(ctx, input)).id }));
}

export async function updateEventAction(id: string, input: EventInput) {
  return run(async (ctx) => {
    await events.updateEvent(ctx, id, input);
  });
}

export async function moveEventAction(id: string, day: string, startMin: number) {
  return run((ctx) => events.moveEvent(ctx, id, day, startMin));
}

export async function deleteEventAction(id: string) {
  return run((ctx) => events.deleteEvent(ctx, id));
}

export async function restoreEventAction(id: string) {
  return run((ctx) => events.restoreEvent(ctx, id));
}

export async function setOccurrenceExcludedAction(id: string, day: string, excluded: boolean) {
  return run((ctx) => events.setOccurrenceExcluded(ctx, id, day, excluded));
}

/** Listes de l'éditeur, et premier créneau libre pour la durée demandée. */
export async function getEventEditorOptionsAction(taskId?: string | null) {
  return read(async (ctx) => {
    const today = dayIn(ctx.tz);
    const [tasks, projects, task] = await Promise.all([
      listTasks(ctx, { status: ["todo", "in_progress"], today }),
      listProjectsWithProgress(ctx, { today }),
      taskId ? getTask(ctx, taskId).catch(() => null) : null,
    ]);
    const slim = (t: { id: string; title: string; estimateMinutes: number | null }) => ({ id: t.id, title: t.title, estimateMinutes: t.estimateMinutes });
    const list = tasks.map(slim);
    if (task && !list.some((t) => t.id === task.id)) list.unshift(slim(task));
    return {
      tasks: list,
      projects: projects.map((p) => ({ id: p.id, name: p.name })),
      slot: await events.suggestSlot(ctx, task?.estimateMinutes ?? 60),
    };
  });
}
