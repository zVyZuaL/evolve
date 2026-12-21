import { and, desc, eq, isNull } from "drizzle-orm";
import { notes } from "../db/schema";
import { NotFoundError, type Ctx } from "../context";
import { logActivity } from "./activity";
import { noteCreateSchema, type NoteCreateInput } from "../validation";

export type Note = typeof notes.$inferSelect;

export async function createNote(ctx: Ctx, input: NoteCreateInput): Promise<Note> {
  const data = noteCreateSchema.parse(input);
  const [row] = await ctx.db.insert(notes).values({ ...data, userId: ctx.userId }).returning();
  await logActivity(ctx, "note", row.id, "create", { kind: row.kind });
  return row;
}

export async function listNotes(ctx: Ctx, opts: { kind?: Note["kind"]; limit?: number } = {}): Promise<Note[]> {
  const where = [eq(notes.userId, ctx.userId), isNull(notes.deletedAt)];
  if (opts.kind) where.push(eq(notes.kind, opts.kind));
  return ctx.db
    .select()
    .from(notes)
    .where(and(...where))
    .orderBy(desc(notes.pinned), desc(notes.createdAt))
    .limit(opts.limit ?? 100);
}

export async function deleteNote(ctx: Ctx, id: string): Promise<void> {
  const [row] = await ctx.db
    .update(notes)
    .set({ deletedAt: new Date() })
    .where(and(eq(notes.id, id), eq(notes.userId, ctx.userId), isNull(notes.deletedAt)))
    .returning({ id: notes.id });
  if (!row) throw new NotFoundError("Note");
  await logActivity(ctx, "note", id, "delete");
}

export async function restoreNote(ctx: Ctx, id: string): Promise<void> {
  const [row] = await ctx.db
    .update(notes)
    .set({ deletedAt: null })
    .where(and(eq(notes.id, id), eq(notes.userId, ctx.userId)))
    .returning({ id: notes.id });
  if (!row) throw new NotFoundError("Note");
  await logActivity(ctx, "note", id, "restore");
}
