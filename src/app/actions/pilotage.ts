"use server";

import * as items from "@/server/services/project-items";
import * as planning from "@/server/services/project-planning";
import * as pilotage from "@/server/services/pilotage";
import type { CharterInput, PlanningInput, ProjectItemKind } from "@/server/validation";
import { read, run } from "./run";

export async function saveItemAction(kind: ProjectItemKind, projectId: string, id: string | null, values: Record<string, unknown>) {
  return run(async (ctx) => {
    if (id) await items.updateItem(ctx, kind, id, values);
    else await items.createItem(ctx, kind, projectId, values);
  });
}

export async function deleteItemAction(kind: ProjectItemKind, id: string) {
  return run((ctx) => items.deleteItem(ctx, kind, id));
}

export async function restoreItemAction(kind: ProjectItemKind, id: string) {
  return run((ctx) => items.restoreItem(ctx, kind, id));
}

export async function saveCharterAction(projectId: string, input: CharterInput) {
  return run((ctx) => pilotage.saveCharter(ctx, projectId, input));
}

export async function setTaskPlanningAction(taskId: string, input: PlanningInput) {
  return run((ctx) => planning.setTaskPlanning(ctx, taskId, input));
}

export async function previewShiftsAction(projectId: string) {
  return read((ctx) => planning.previewShifts(ctx, projectId));
}

export async function applyShiftsAction(projectId: string) {
  return run((ctx) => planning.applyShifts(ctx, projectId));
}

export async function setRaciAction(taskId: string, stakeholderId: string, role: planning.RaciRole | null) {
  return run((ctx) => planning.setRaci(ctx, taskId, stakeholderId, role));
}

export async function buildReportAction(projectId: string) {
  return read((ctx) => pilotage.buildStatusReport(ctx, projectId));
}
