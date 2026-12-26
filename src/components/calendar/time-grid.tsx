"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { DndContext, MouseSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { GripVertical, MapPin, Repeat } from "lucide-react";
import type { DayItem } from "@/server/services/calendar";
import type { TaskWithProject } from "@/server/services/tasks";
import { layoutDay, type EventView, type Segment } from "@/lib/calendar";
import { formatDayShort, formatMinutes, formatWeekdayShort, minutesIn, minutesToTime } from "@/lib/dates";
import { PRIORITY } from "@/config/labels";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useUrlFilters } from "@/lib/use-url-filters";
import { cn } from "@/lib/utils";
import { moveEventAction } from "@/app/actions/events";
import { EventChip, ItemChip, KIND_STYLE } from "./chips";
import { useEventEditor } from "./event-editor";

const HOUR = 48; // pixels
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const snap = (px: number) => Math.max(0, Math.min(1425, Math.round((px / HOUR) * 4) * 15));

type Props = { days: string[]; today: string; tz: string; events: EventView[]; items: DayItem[]; toPlace: TaskWithProject[] };

/** Vues jour et semaine : grille horaire, glisser-déposer pour déplacer ou réserver un créneau. */
export function TimeGrid({ days, today, tz, events, items, toPlace }: Props) {
  const editor = useEventEditor();
  const [, start] = useTransition();
  const scroller = useRef<HTMLDivElement>(null);
  const [moved, setMoved] = useState<Record<string, { day: string; startMin: number; from: string }>>({});
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
  );
  const single = days.length === 1;

  // Ouvre la grille vers 8 h et, sur mobile, sur la colonne du jour
  const firstDay = days[0];
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const head = el.querySelector<HTMLElement>("[data-head]");
    el.scrollTop = 7.5 * HOUR;
    const col = el.querySelector<HTMLElement>("[data-today]");
    el.scrollLeft = col && head ? col.offsetLeft - 48 : 0;
  }, [firstDay, single]);

  const shown = events.map((e) => {
    const m = moved[e.id];
    // Le déplacement local s'efface dès que la page rafraîchie contient la nouvelle position
    if (!m || m.from !== `${e.day}:${e.startMin}`) return e;
    const length = e.endMin - e.startMin + (e.lastDay > e.day ? 1440 : 0);
    const crosses = m.startMin + length > 1440;
    return { ...e, day: m.day, startMin: m.startMin, endMin: crosses ? 1440 : m.startMin + length, lastDay: m.day };
  });

  const onDragEnd = (e: DragEndEvent) => {
    const top = e.active.rect.current.translated?.top;
    if (!e.over || top === undefined) return;
    const day = String(e.over.id);
    const startMin = snap(top - e.over.rect.top);
    const data = e.active.data.current as { task?: TaskWithProject; event?: EventView };
    if (data.task) {
      const length = data.task.estimateMinutes ?? 60;
      editor.newEvent({ kind: "time_block", taskId: data.task.id, date: day, startTime: minutesToTime(startMin), endTime: minutesToTime(startMin + length) });
    } else if (data.event) {
      const ev = data.event;
      if (ev.day === day && ev.startMin === startMin) return;
      setMoved((m) => ({ ...m, [ev.id]: { day, startMin, from: `${ev.day}:${ev.startMin}` } }));
      start(async () => {
        const r = await moveEventAction(ev.id, day, startMin);
        if (r.ok) return void toast(`Déplacé au ${formatDayShort(day)} à ${minutesToTime(startMin)}`, { description: ev.title });
        toast.error(r.error);
        setMoved((m) => Object.fromEntries(Object.entries(m).filter(([k]) => k !== ev.id)));
      });
    }
  };

  // Largeur minimale commune à l'en-tête et à la grille, pour que les colonnes restent alignées
  const cols = { gridTemplateColumns: `3rem repeat(${days.length}, minmax(0, 1fr))`, minWidth: single ? undefined : 48 + 104 * days.length };
  return (
    <DndContext id="calendar" sensors={sensors} onDragEnd={onDragEnd}>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_14rem]">
        <div ref={scroller} tabIndex={0} role="region" aria-label="Grille horaire" className="relative max-h-[70dvh] min-h-96 overflow-auto rounded-xl border border-border bg-surface/50">
          <div data-head className="sticky top-0 z-20 grid border-b border-border bg-bg-subtle" style={cols}>
            <div className="sticky left-0 z-10 border-r border-border bg-bg-subtle" />
            {days.map((d) => (
              <DayHead key={d} day={d} today={today} single={single} events={shown.filter((e) => e.allDay && e.day <= d && e.lastDay >= d)} items={items.filter((i) => i.date === d)} />
            ))}
          </div>
          <div className="grid" style={cols}>
            <div className="sticky left-0 z-10 border-r border-border bg-bg-subtle">
              {HOURS.map((h) => (
                <div key={h} style={{ height: HOUR }} className="relative">
                  {h > 0 && <span className="absolute -top-2 right-1.5 text-[10px] tabular-nums text-fg-subtle">{h} h</span>}
                </div>
              ))}
            </div>
            {days.map((d) => (
              <DayColumn key={d} day={d} today={today} tz={tz} segments={layoutDay(shown, d)} />
            ))}
          </div>
        </div>
        <TasksToPlace tasks={toPlace} />
      </div>
    </DndContext>
  );
}

function DayHead({ day, today, single, events, items }: { day: string; today: string; single: boolean; events: EventView[]; items: DayItem[] }) {
  const { set } = useUrlFilters();
  return (
    <div data-day={day} data-today={day === today || undefined} className="min-w-0 border-r border-border p-1.5 last:border-r-0">
      {!single && (
        <button onClick={() => set({ view: "day", date: day })} aria-label={`Voir le ${formatDayShort(day)}`} className="mx-auto mb-1 flex items-center gap-1 rounded-md px-1.5 text-xs hover:bg-surface-hover cursor-pointer">
          <span className="text-fg-subtle">{formatWeekdayShort(day)}</span>
          <span className={cn("flex size-6 items-center justify-center rounded-full font-medium tabular-nums", day === today && "bg-accent text-white")}>{Number(day.slice(8))}</span>
        </button>
      )}
      <div className="flex max-h-28 flex-col gap-0.5 overflow-y-auto">
        {events.map((e) => <EventChip key={e.key} event={e} />)}
        {items.map((i) => <ItemChip key={i.key} item={i} />)}
        {single && events.length + items.length === 0 && <p className="px-1 py-0.5 text-[11px] text-fg-subtle">Rien sur la journée entière</p>}
      </div>
    </div>
  );
}

function DayColumn({ day, today, tz, segments }: { day: string; today: string; tz: string; segments: Segment[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: day });
  const editor = useEventEditor();
  return (
    <div
      ref={setNodeRef}
      data-column={day}
      className={cn("relative border-r border-border last:border-r-0", day === today && "bg-accent/[0.03]", isOver && "bg-accent-soft")}
      style={{ height: 24 * HOUR, backgroundImage: `repeating-linear-gradient(to bottom, var(--border) 0 1px, transparent 1px ${HOUR}px)` }}
    >
      {HOURS.map((h) => (
        <button
          key={h}
          type="button"
          tabIndex={-1}
          aria-label={`Ajouter le ${formatDayShort(day)} à ${h} h`}
          onClick={() => editor.newEvent({ date: day, startTime: minutesToTime(h * 60), endTime: minutesToTime(h * 60 + 60) })}
          className="absolute inset-x-0 transition-colors hover:bg-surface-hover/60 cursor-pointer"
          style={{ top: h * HOUR + 1, height: HOUR - 1 }}
        />
      ))}
      {segments.map((s) => <EventBlock key={s.event.key} segment={s} />)}
      {day === today && <NowLine tz={tz} />}
    </div>
  );
}

function EventBlock({ segment: { event, start, end, column, columns } }: { segment: Segment }) {
  const editor = useEventEditor();
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: event.key, data: { event }, disabled: Boolean(event.recurrence) });
  const height = ((end - start) / 60) * HOUR - 2;
  const time = `${minutesToTime(event.startMin)} – ${minutesToTime(event.endMin)}`;
  return (
    <button
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      type="button"
      aria-label={`${event.title}, ${time}`}
      title={`${event.title}, ${time}`}
      onClick={() => editor.openEvent(event)}
      className={cn(
        "absolute z-[1] flex flex-col overflow-hidden rounded-md bg-surface px-1.5 text-left text-[11px] leading-4 transition-[filter] hover:brightness-125 cursor-pointer",
        height > 34 ? "py-1" : "justify-center",
        isDragging && "z-30 shadow-pop",
      )}
      style={{
        top: (start / 60) * HOUR + 1,
        height,
        left: `calc(${(column / columns) * 100}% + 2px)`,
        width: `calc(${100 / columns}% - 4px)`,
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
      }}
    >
      <span className={cn("absolute inset-0 -z-10 border-l-2", KIND_STYLE[event.kind])} />
      <span className={cn("truncate font-medium text-fg", event.taskDone && "text-fg-muted line-through")}>{event.title}</span>
      {height > 34 && (
        <span className="flex items-center gap-1 truncate text-[10px] text-fg-muted">
          <span className="tabular-nums">{time}</span>
          {event.recurrence && <Repeat className="size-2.5 shrink-0" />}
        </span>
      )}
      {height > 60 && (event.location || event.projectName) && (
        <span className="flex items-center gap-1 truncate text-[10px] text-fg-muted">
          {event.location ? <MapPin className="size-2.5 shrink-0" /> : <span className="size-1.5 shrink-0 rounded-full" style={{ background: event.projectColor ?? "var(--fg-subtle)" }} />}
          <span className="truncate">{event.location ?? event.projectName}</span>
        </span>
      )}
    </button>
  );
}

function NowLine({ tz }: { tz: string }) {
  const [min, setMin] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setMin(minutesIn(tz, new Date()));
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [tz]);
  if (min === null) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 z-[2] flex items-center" style={{ top: (min / 60) * HOUR }}>
      <span className="-ml-1 size-2 rounded-full bg-danger" />
      <span className="h-px flex-1 bg-danger" />
    </div>
  );
}

function TasksToPlace({ tasks }: { tasks: TaskWithProject[] }) {
  return (
    <Card className="self-start">
      <CardHeader><CardTitle>Tâches sans créneau</CardTitle></CardHeader>
      <CardContent className="flex flex-col gap-1.5">
        {tasks.length === 0 ? (
          <p className="py-3 text-center text-xs text-fg-subtle">Chaque tâche ouverte a son créneau.</p>
        ) : (
          <>
            <p className="mb-1 text-[11px] text-fg-subtle">Glisse une tâche dans la grille, ou touche-la pour prendre le premier créneau libre.</p>
            {tasks.map((t) => <PlaceableTask key={t.id} task={t} />)}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function PlaceableTask({ task }: { task: TaskWithProject }) {
  const editor = useEventEditor();
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: `task:${task.id}`, data: { task } });
  return (
    <button
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      type="button"
      aria-label={`Réserver un créneau pour « ${task.title} »`}
      onClick={() => editor.newEvent({ kind: "time_block", taskId: task.id })}
      style={transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined}
      className={cn("flex items-center gap-1.5 rounded-lg border border-border bg-bg-subtle px-2 py-1.5 text-left hover:border-border-strong cursor-pointer", isDragging && "relative z-50 shadow-pop")}
    >
      <GripVertical className="hidden size-3.5 shrink-0 text-fg-subtle xl:block" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs text-fg">{task.title}</span>
        <span className="text-[10px] text-fg-subtle">
          {PRIORITY[task.priority].label}
          {task.estimateMinutes ? `, ${formatMinutes(task.estimateMinutes)}` : ""}
        </span>
      </span>
    </button>
  );
}
