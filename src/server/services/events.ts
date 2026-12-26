import { and, asc, eq, getTableColumns, gt, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { events, projects, tasks } from "../db/schema";
import { NotFoundError, type Ctx } from "../context";
import { eventInputSchema, type EventInput } from "../validation";
import { addDays, dayIn, diffDays, minutesIn, minutesToTime, startOfDayUtc, timeToMinutes, zonedToUtc, type DateStr } from "@/lib/dates";
import { buildRule, excludedDates, occurrencesBetween, parseRRule } from "@/lib/recurrence";
import { logActivity } from "./activity";
import { assertProject } from "./project-items";
import { getTask, rescheduleTask } from "./tasks";

type EventRow = typeof events.$inferSelect;
export type CalendarEvent = EventRow & {
  projectName: string | null;
  projectColor: string | null;
  taskTitle: string | null;
  taskDone: boolean | null;
  /** Identifiant unique de l'occurrence (une série en a plusieurs) */
  key: string;
  /** Jour de cette occurrence, et premier jour de la série */
  day: DateStr;
  seriesStart: DateStr;
};

/**
 * Événements dont la fin est après `from` et qui commencent avant `to`, séries dépliées.
 * L'heure locale d'une série est conservée aux changements d'heure.
 */
export async function listEventsBetween(ctx: Ctx, from: Date, to: Date): Promise<CalendarEvent[]> {
  const rows = await ctx.db
    .select({ ...getTableColumns(events), projectName: projects.name, projectColor: projects.color, taskTitle: tasks.title, taskDone: sql<boolean | null>`${tasks.status} = 'done'` })
    .from(events)
    .leftJoin(projects, and(eq(projects.id, events.projectId), isNull(projects.deletedAt)))
    .leftJoin(tasks, and(eq(tasks.id, events.taskId), isNull(tasks.deletedAt)))
    .where(and(eq(events.userId, ctx.userId), isNull(events.deletedAt), lt(events.startAt, to), or(isNotNull(events.recurrence), gt(events.endAt, from))))
    .orderBy(asc(events.startAt));
  const out: CalendarEvent[] = [];
  for (const e of rows) {
    const seriesStart = dayIn(ctx.tz, e.startAt);
    if (!e.recurrence) {
      out.push({ ...e, key: e.id, day: seriesStart, seriesStart });
      continue;
    }
    const startMin = minutesIn(ctx.tz, e.startAt);
    const endMin = minutesIn(ctx.tz, e.endAt);
    const span = diffDays(dayIn(ctx.tz, e.endAt), seriesStart);
    for (const day of occurrencesBetween(e.recurrence, seriesStart, addDays(dayIn(ctx.tz, from), -span), dayIn(ctx.tz, to))) {
      const startAt = zonedToUtc(day, startMin, ctx.tz);
      const endAt = zonedToUtc(addDays(day, span), endMin, ctx.tz);
      if (startAt < to && endAt > from) out.push({ ...e, startAt, endAt, key: `${e.id}:${day}`, day, seriesStart });
    }
  }
  return out.sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
}

export async function getEvent(ctx: Ctx, id: string): Promise<EventRow> {
  const e = await ctx.db.query.events.findFirst({ where: and(eq(events.id, id), eq(events.userId, ctx.userId), isNull(events.deletedAt)) });
  if (!e) throw new NotFoundError("Événement");
  return e;
}

/** Vérifie la saisie et la convertit en ligne de base de données. */
async function toRow(ctx: Ctx, input: EventInput, before?: EventRow) {
  const { date, endDate, startTime, endTime, until, recurrence, ...d } = eventInputSchema.parse(input);
  if (recurrence && !parseRRule(recurrence)) throw new Error("Répétition invalide");
  let projectId = d.projectId ?? null;
  if (projectId && projectId !== before?.projectId) await assertProject(ctx, projectId);
  if (d.taskId && d.taskId !== before?.taskId) projectId ??= (await getTask(ctx, d.taskId)).projectId;

  let startAt: Date, endAt: Date;
  if (d.allDay) {
    startAt = startOfDayUtc(date, ctx.tz);
    endAt = startOfDayUtc(addDays(endDate ?? date, 1), ctx.tz);
  } else {
    const [s, e] = [timeToMinutes(startTime!), timeToMinutes(endTime!)];
    startAt = zonedToUtc(date, s, ctx.tz);
    endAt = zonedToUtc(e < s ? addDays(date, 1) : date, e, ctx.tz);
  }
  return {
    ...d,
    projectId,
    taskId: d.taskId ?? null,
    startAt,
    endAt,
    recurrence: recurrence ? buildRule(recurrence, { until, excluded: before?.recurrence ? excludedDates(before.recurrence) : [] }) : null,
  };
}

/** Un créneau réservé planifie aussi la tâche ce jour-là, pour que Tasks et Calendar concordent. */
async function syncTaskDay(ctx: Ctx, e: EventRow) {
  if (e.kind !== "time_block" || !e.taskId || e.recurrence) return;
  const task = await getTask(ctx, e.taskId).catch(() => null);
  const day = dayIn(ctx.tz, e.startAt);
  if (task && (task.status === "todo" || task.status === "in_progress") && task.scheduledDate !== day) await rescheduleTask(ctx, task.id, day);
}

export async function createEvent(ctx: Ctx, input: EventInput): Promise<EventRow> {
  const values = await toRow(ctx, input);
  const [row] = await ctx.db.insert(events).values({ ...values, userId: ctx.userId }).returning();
  await logActivity(ctx, "event", row.id, "create", { title: row.title });
  await syncTaskDay(ctx, row);
  return row;
}

/** Remplace l'événement (toute la série s'il se répète). */
export async function updateEvent(ctx: Ctx, id: string, input: EventInput): Promise<EventRow> {
  const before = await getEvent(ctx, id);
  const values = await toRow(ctx, input, before);
  const [row] = await ctx.db.update(events).set(values).where(eq(events.id, id)).returning();
  await logActivity(ctx, "event", id, "update", { title: row.title });
  await syncTaskDay(ctx, row);
  return row;
}

export async function deleteEvent(ctx: Ctx, id: string): Promise<void> {
  await getEvent(ctx, id);
  await ctx.db.update(events).set({ deletedAt: new Date() }).where(eq(events.id, id));
  await logActivity(ctx, "event", id, "delete");
}

export async function restoreEvent(ctx: Ctx, id: string): Promise<void> {
  const [row] = await ctx.db.update(events).set({ deletedAt: null }).where(and(eq(events.id, id), eq(events.userId, ctx.userId))).returning({ id: events.id });
  if (!row) throw new NotFoundError("Événement");
  await logActivity(ctx, "event", id, "restore");
}

/** Retire ou rétablit une seule date d'une série. */
export async function setOccurrenceExcluded(ctx: Ctx, id: string, day: DateStr, excluded: boolean): Promise<void> {
  const e = await getEvent(ctx, id);
  if (!e.recurrence) throw new Error("Cet événement ne se répète pas");
  const dates = excludedDates(e.recurrence).filter((d) => d !== day);
  const recurrence = buildRule(e.recurrence, { until: parseRRule(e.recurrence)?.until, excluded: excluded ? [...dates, day] : dates });
  await ctx.db.update(events).set({ recurrence }).where(eq(events.id, id));
  await logActivity(ctx, "event", id, "update", { [excluded ? "removed" : "restored"]: day });
}

/** Déplace un événement simple en gardant sa durée (glisser-déposer). */
export async function moveEvent(ctx: Ctx, id: string, day: DateStr, startMin: number): Promise<void> {
  const e = await getEvent(ctx, id);
  if (e.recurrence || e.allDay) throw new Error("Ouvre l'événement pour changer sa date");
  const startAt = zonedToUtc(day, startMin, ctx.tz);
  const endAt = new Date(startAt.getTime() + (e.endAt.getTime() - e.startAt.getTime()));
  const [row] = await ctx.db.update(events).set({ startAt, endAt }).where(eq(events.id, id)).returning();
  await logActivity(ctx, "event", id, "update", { startAt: { from: e.startAt, to: startAt } });
  await syncTaskDay(ctx, row);
}

const WORK_DAY = { start: 9 * 60, end: 19 * 60 };

/** Premier créneau libre assez long, entre 9 h et 19 h, dans les 14 prochains jours. */
export async function suggestSlot(ctx: Ctx, minutes: number, now = new Date()) {
  const length = Math.min(minutes, WORK_DAY.end - WORK_DAY.start);
  const today = dayIn(ctx.tz, now);
  const busy = (await listEventsBetween(ctx, now, startOfDayUtc(addDays(today, 14), ctx.tz))).filter((e) => !e.allDay && e.kind !== "deadline");
  for (let i = 0; i < 14; i++) {
    const day = addDays(today, i);
    const first = i === 0 ? Math.max(WORK_DAY.start, Math.ceil((minutesIn(ctx.tz, now) + 5) / 15) * 15) : WORK_DAY.start;
    for (let m = first; m + length <= WORK_DAY.end; m += 15) {
      const [from, to] = [zonedToUtc(day, m, ctx.tz), zonedToUtc(day, m + length, ctx.tz)];
      if (!busy.some((e) => e.startAt < to && e.endAt > from)) return { date: day, startTime: minutesToTime(m), endTime: minutesToTime(m + length) };
    }
  }
  return { date: today, startTime: "09:00", endTime: minutesToTime(WORK_DAY.start + length) };
}
