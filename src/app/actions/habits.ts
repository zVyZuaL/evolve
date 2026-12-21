"use server";

import * as habits from "@/server/services/habits";
import { run } from "./run";

export async function setHabitDoneAction(habitId: string, done: boolean) {
  return run((ctx) => habits.setHabitDone(ctx, habitId, done));
}
