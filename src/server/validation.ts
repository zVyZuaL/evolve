import { z } from "zod";

export const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date attendue au format AAAA-MM-JJ");
export const priorityEnum = z.enum(["low", "medium", "high", "urgent"]);
export const taskStatusEnum = z.enum(["todo", "in_progress", "done", "cancelled"]);
export const projectCategoryEnum = z.enum(["professional", "entrepreneurial", "associative", "academic", "personal"]);
export const projectStatusEnum = z.enum(["todo", "in_progress", "paused", "done"]);

export const taskCreateSchema = z.object({
  title: z.string().trim().min(1, "Le titre est obligatoire").max(300),
  description: z.string().max(10_000).nullish(),
  projectId: z.uuid().nullish(),
  goalId: z.uuid().nullish(),
  category: z.string().max(60).nullish(),
  priority: priorityEnum.default("medium"),
  status: taskStatusEnum.default("todo"),
  dueDate: dateStr.nullish(),
  scheduledDate: dateStr.nullish(),
  estimateMinutes: z.number().int().min(1).max(24 * 60).nullish(),
  recurrence: z.string().max(200).nullish(),
});
export type TaskCreateInput = z.input<typeof taskCreateSchema>;

export const taskUpdateSchema = taskCreateSchema.partial();
export type TaskUpdateInput = z.input<typeof taskUpdateSchema>;

export const noteCreateSchema = z.object({
  title: z.string().trim().max(300).nullish(),
  content: z.string().trim().min(1, "La note est vide").max(50_000),
  kind: z.enum(["quick", "idea", "note", "reflection", "info", "resource", "link", "meeting", "concept"]).default("note"),
  url: z.url().nullish(),
  projectId: z.uuid().nullish(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
});
export type NoteCreateInput = z.input<typeof noteCreateSchema>;
