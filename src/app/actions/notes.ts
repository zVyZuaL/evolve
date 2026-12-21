"use server";

import * as notes from "@/server/services/notes";
import { run } from "./run";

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
