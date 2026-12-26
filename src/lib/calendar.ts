import type { CalendarEvent } from "@/server/services/events";
import { dayIn, minutesIn, type DateStr } from "./dates";

/** Événement prêt à afficher : jours et minutes à l'heure locale de l'utilisateur. */
export type EventView = Pick<
  CalendarEvent,
  "id" | "key" | "title" | "description" | "location" | "kind" | "allDay" | "recurrence" | "projectId" | "projectName" | "projectColor" | "taskId" | "taskTitle" | "taskDone" | "day" | "seriesStart"
> & { lastDay: DateStr; startMin: number; endMin: number };

export function toEventView(e: CalendarEvent, tz: string): EventView {
  return {
    id: e.id,
    key: e.key,
    title: e.title,
    description: e.description,
    location: e.location,
    kind: e.kind,
    allDay: e.allDay,
    recurrence: e.recurrence,
    projectId: e.projectId,
    projectName: e.projectName,
    projectColor: e.projectColor,
    taskId: e.taskId,
    taskTitle: e.taskTitle,
    taskDone: e.taskDone,
    day: e.day,
    seriesStart: e.seriesStart,
    // La fin est exclue : un événement qui finit à minuit appartient encore au jour précédent
    lastDay: dayIn(tz, new Date(e.endAt.getTime() - 1)),
    startMin: minutesIn(tz, e.startAt),
    endMin: minutesIn(tz, e.endAt) || 1440,
  };
}

export type Segment = { event: EventView; start: number; end: number; column: number; columns: number };

/** Durée minimale affichée, pour qu'un événement court reste lisible */
const MIN_VISIBLE = 25;

/** Place les événements d'une journée ; ceux qui se chevauchent sont mis côte à côte. */
export function layoutDay(events: EventView[], day: DateStr): Segment[] {
  const segments = events
    .filter((e) => !e.allDay && e.day <= day && e.lastDay >= day)
    .map((event) => {
      const start = event.day === day ? event.startMin : 0;
      const end = event.lastDay === day ? event.endMin : 1440;
      return { event, start: Math.min(start, 1440 - MIN_VISIBLE), end: Math.max(end, Math.min(start, 1440 - MIN_VISIBLE) + MIN_VISIBLE), column: 0, columns: 1 };
    })
    .sort((a, b) => a.start - b.start || b.end - a.end);
  let group: Segment[] = [];
  let groupEnd = -1;
  const close = () => {
    const columns = Math.max(0, ...group.map((s) => s.column)) + 1;
    for (const s of group) s.columns = columns;
    group = [];
  };
  for (const s of segments) {
    if (s.start >= groupEnd) close();
    const taken = new Set(group.filter((g) => g.end > s.start).map((g) => g.column));
    while (taken.has(s.column)) s.column++;
    group.push(s);
    groupEnd = group.length === 1 ? s.end : Math.max(groupEnd, s.end);
  }
  close();
  return segments;
}
