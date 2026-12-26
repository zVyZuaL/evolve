"use server";

import * as habits from "@/server/services/habits";
import type { HabitInput } from "@/server/validation";
import { run } from "./run";

/** Coche ou décoche une habitude, aujourd'hui par défaut ou un jour passé. */
export async function setHabitDoneAction(habitId: string, done: boolean, day?: string) {
  return run((ctx) => habits.setHabitDone(ctx, habitId, done, day));
}

export async function createHabitAction(input: HabitInput) {
  return run(async (ctx) => {
    await habits.createHabit(ctx, input);
  });
}

export async function updateHabitAction(id: string, input: HabitInput) {
  return run(async (ctx) => {
    await habits.updateHabit(ctx, id, input);
  });
}

export async function setHabitArchivedAction(id: string, archived: boolean) {
  return run((ctx) => habits.setHabitArchived(ctx, id, archived));
}
