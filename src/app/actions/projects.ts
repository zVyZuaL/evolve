"use server";

import * as projects from "@/server/services/projects";
import * as notes from "@/server/services/notes";
import type { ProjectCreateInput, ProjectUpdateInput, NoteCreateInput } from "@/server/validation";
import { run } from "./run";

export async function createProjectAction(input: ProjectCreateInput) {
  return run(async (ctx) => ({ id: (await projects.createProject(ctx, input)).id }));
}

export async function updateProjectAction(id: string, input: ProjectUpdateInput) {
  return run(async (ctx) => {
    await projects.updateProject(ctx, id, input);
  });
}

export async function moveProjectAction(id: string, status: "todo" | "in_progress" | "paused" | "done", index: number) {
  return run((ctx) => projects.moveProject(ctx, id, status, index));
}

export async function deleteProjectAction(id: string) {
  return run((ctx) => projects.deleteProject(ctx, id));
}

export async function restoreProjectAction(id: string) {
  return run((ctx) => projects.restoreProject(ctx, id));
}

export async function createProjectNoteAction(projectId: string, input: Omit<NoteCreateInput, "projectId">) {
  return run(async (ctx) => {
    await projects.getProject(ctx, projectId);
    await notes.createNote(ctx, { ...input, projectId });
  });
}
