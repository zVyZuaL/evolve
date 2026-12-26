"use client";

import Link from "next/link";
import { CalendarCheck, Flag, FolderKanban, Milestone, Target } from "lucide-react";
import type { DayItem } from "@/server/services/calendar";
import type { EventView } from "@/lib/calendar";
import { useTaskEditor } from "@/components/tasks/task-editor";
import { EVENT_KIND } from "@/config/labels";
import { minutesToTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useEventEditor } from "./event-editor";

export const KIND_STYLE = {
  appointment: "border-accent bg-accent/20",
  time_block: "border-info bg-info/20",
  deadline: "border-danger bg-danger/20",
} as const;

const ITEM = {
  planned: { label: "Tâche planifiée", icon: CalendarCheck },
  due: { label: "Échéance de tâche", icon: Flag },
  milestone: { label: "Jalon", icon: Milestone },
  project: { label: "Échéance de projet", icon: FolderKanban },
  goal: { label: "Échéance d'objectif", icon: Target },
} as const;

const base = "flex w-full min-w-0 items-center gap-1 rounded px-1.5 py-0.5 text-left text-[11px] leading-4 text-fg transition hover:brightness-125 cursor-pointer";

/** Tâche, jalon ou échéance d'une journée. */
export function ItemChip({ item }: { item: DayItem }) {
  const editor = useTaskEditor();
  const { label, icon: Icon } = ITEM[item.kind];
  const inner = (
    <>
      <Icon className={cn("size-3 shrink-0", item.kind === "planned" ? "text-fg-muted" : "text-danger")} />
      <span className="truncate">{item.label}</span>
    </>
  );
  const props = {
    title: `${label} : ${item.label}`,
    className: base,
    style: { background: `color-mix(in srgb, ${item.color ?? "#6b6b76"} 18%, transparent)` },
  };
  if (item.task) return <button type="button" {...props} onClick={() => editor.openTask(item.task!)}>{inner}</button>;
  return <Link href={item.href!} {...props}>{inner}</Link>;
}

/** Événement sur une ligne (journée entière ou vue mois). */
export function EventChip({ event, showTime }: { event: EventView; showTime?: boolean }) {
  const editor = useEventEditor();
  return (
    <button type="button" onClick={() => editor.openEvent(event)} title={event.title} className={cn(base, "border-l-2", KIND_STYLE[event.kind])}>
      {showTime && !event.allDay && <span className="shrink-0 tabular-nums text-fg-muted">{minutesToTime(event.startMin)}</span>}
      <span className={cn("truncate", event.taskDone && "text-fg-muted line-through")}>{event.title}</span>
    </button>
  );
}

export function CalendarLegend() {
  const dot = { accent: "bg-accent", info: "bg-info", danger: "bg-danger" };
  return (
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-fg-subtle">
      {Object.values(EVENT_KIND).map((k) => (
        <span key={k.label} className="flex items-center gap-1.5"><span className={cn("h-3 w-0.5 rounded-full", dot[k.tone])} /> {k.label}</span>
      ))}
      {Object.values(ITEM).map(({ label, icon: Icon }) => (
        <span key={label} className="flex items-center gap-1"><Icon className="size-3" /> {label}</span>
      ))}
    </div>
  );
}
