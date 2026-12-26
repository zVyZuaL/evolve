"use server";

import * as goals from "@/server/services/goals";
import { listProjectsWithProgress } from "@/server/services/projects";
import type { GoalCreateInput, GoalStepInput, GoalStepUpdateInput, GoalUpdateInput } from "@/server/validation";
import { read, run } from "./run";

export async function createGoalAction(input: GoalCreateInput, steps: string[]) {
  return run(async (ctx) => ({ id: (await goals.createGoal(ctx, input, steps)).id }));
}

export async function updateGoalAction(id: string, input: GoalUpdateInput) {
  return run(async (ctx) => {
    await goals.updateGoal(ctx, id, input);
  });
}

export async function deleteGoalAction(id: string) {
  return run((ctx) => goals.deleteGoal(ctx, id));
}

export async function restoreGoalAction(id: string) {
  return run((ctx) => goals.restoreGoal(ctx, id));
}

export async function addStepAction(goalId: string, input: GoalStepInput) {
  return run(async (ctx) => {
    await goals.addStep(ctx, goalId, input);
  });
}

export async function updateStepAction(id: string, input: GoalStepUpdateInput) {
  return run(async (ctx) => {
    await goals.updateStep(ctx, id, input);
  });
}

export async function deleteStepAction(id: string) {
  return run(async (ctx) => {
    await goals.deleteStep(ctx, id);
  });
}

export async function getGoalProjectsAction() {
  return read(async (ctx) => (await listProjectsWithProgress(ctx)).map((p) => ({ id: p.id, name: p.name })));
}
