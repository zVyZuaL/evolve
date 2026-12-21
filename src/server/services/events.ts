import { and, asc, eq, getTableColumns, gte, isNull, lt } from "drizzle-orm";
import { events, projects } from "../db/schema";
import type { Ctx } from "../context";

export type CalendarEvent = typeof events.$inferSelect & { projectName: string | null };

/** Événements dont la fin est après `from` et qui commencent avant `to`. */
export async function listEventsBetween(ctx: Ctx, from: Date, to: Date): Promise<CalendarEvent[]> {
  return ctx.db
    .select({ ...eventCols, projectName: projects.name })
    .from(events)
    .leftJoin(projects, eq(projects.id, events.projectId))
    .where(and(eq(events.userId, ctx.userId), isNull(events.deletedAt), gte(events.endAt, from), lt(events.startAt, to)))
    .orderBy(asc(events.startAt));
}

const eventCols = getTableColumns(events);
