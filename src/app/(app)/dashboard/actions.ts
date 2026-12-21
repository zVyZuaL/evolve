"use server";

import { refresh } from "next/cache";
import { ZodError } from "zod";
import { getCtx } from "@/server/session";
import * as tasks from "@/server/services/tasks";
import * as habits from "@/server/services/habits";
import * as notes from "@/server/services/notes";
import type { TaskCreateInput } from "@/server/validation";
import { addDays, dayIn } from "@/lib/dates";

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

async function run<T>(fn: (ctx: Awaited<ReturnType<typeof getCtx>>) => Promise<T>): Promise<ActionResult<T>> {
  try {
    const ctx = await getCtx();
    const data = await fn(ctx);
    refresh();
    return { ok: true, data };
  } catch (e) {
    if (e instanceof ZodError) return { ok: false, error: e.issues[0]?.message ?? "Données invalides" };
    if (e instanceof Error && "digest" in e) throw e; // redirections Next.js
    return { ok: false, error: e instanceof Error ? e.message : "Erreur inattendue" };
  }
}

export async function createTaskAction(input: TaskCreateInput) {
  return run(async (ctx) => {
    const t = await tasks.createTask(ctx, input);
    return { id: t.id };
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

export async function postponeTaskAction(id: string) {
  return run(async (ctx) => {
    const tomorrow = addDays(dayIn(ctx.tz), 1);
    await tasks.rescheduleTask(ctx, id, tomorrow);
    const t = await tasks.getTask(ctx, id);
    // Si l'échéance est passée ou aujourd'hui, on la décale aussi pour ne pas la garder « en retard »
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

export async function setHabitDoneAction(habitId: string, done: boolean) {
  return run((ctx) => habits.setHabitDone(ctx, habitId, done));
}

export async function createQuickNoteAction(content: string) {
  return run(async (ctx) => {
    await notes.createNote(ctx, { content, kind: "quick" });
  });
}

export async function deleteNoteAction(id: string) {
  return run((ctx) => notes.deleteNote(ctx, id));
}

export async function restoreNoteAction(id: string) {
  return run((ctx) => notes.restoreNote(ctx, id));
}
