"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { DndContext, PointerSensor, KeyboardSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { GripVertical, Plus } from "lucide-react";
import type { TaskWithProject } from "@/server/services/tasks";
import { addDays, formatDayShort, formatMinutes, formatWeekdayShort } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { moveTaskToDateAction } from "@/app/actions/tasks";
import { TaskRow } from "./task-row";
import { useTaskEditor } from "./task-editor";

/** Vue semaine : une colonne par jour, glisser-déposer une tâche pour la déplacer. */
export function WeekBoard({ tasks, weekStart, today, capacity }: { tasks: TaskWithProject[]; weekStart: string; today: string; capacity: number }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const [, start] = useTransition();
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));
  const dayOf = (t: TaskWithProject) => overrides[t.id] ?? t.scheduledDate ?? t.dueDate ?? today;

  const onDragEnd = (e: DragEndEvent) => {
    const id = String(e.active.id);
    const date = e.over?.id ? String(e.over.id) : null;
    const task = tasks.find((t) => t.id === id);
    if (!task || !date || dayOf(task) === date) return;
    setOverrides((o) => ({ ...o, [id]: date }));
    start(async () => {
      const r = await moveTaskToDateAction(id, date);
      if (!r.ok) {
        toast.error(r.error);
        setOverrides((o) => {
          const n = { ...o };
          delete n[id];
          return n;
        });
      } else toast(`Déplacée au ${formatDayShort(date)}`, { description: task.title });
    });
  };

  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-7">
        {days.map((d) => {
          const list = tasks.filter((t) => dayOf(t) === d || (d === weekStart && dayOf(t) < weekStart));
          return <DayColumn key={d} date={d} today={today} tasks={list} capacity={capacity} />;
        })}
      </div>
    </DndContext>
  );
}

function DayColumn({ date, today, tasks, capacity }: { date: string; today: string; tasks: TaskWithProject[]; capacity: number }) {
  const { setNodeRef, isOver } = useDroppable({ id: date });
  const editor = useTaskEditor();
  const load = tasks.reduce((s, t) => s + (t.estimateMinutes ?? 30), 0);
  const pct = Math.min(100, Math.round((load / capacity) * 100));
  const past = date < today;
  return (
    <section
      ref={setNodeRef}
      aria-label={`${formatWeekdayShort(date)} ${formatDayShort(date)}`}
      className={cn(
        "flex min-h-40 flex-col rounded-xl border bg-surface/50 transition-colors",
        isOver ? "border-accent/60 bg-accent-soft" : "border-border",
        date === today && "border-accent/40",
        past && "opacity-70",
      )}
    >
      <header className="flex items-center justify-between px-3 pt-3">
        <p className="text-xs font-medium">
          <span className={cn("capitalize", date === today ? "text-accent" : "text-fg")}>{formatWeekdayShort(date)}</span>{" "}
          <span className="text-fg-subtle">{formatDayShort(date)}</span>
        </p>
        <button onClick={() => editor.newTask({ scheduledDate: date })} aria-label={`Ajouter une tâche le ${formatDayShort(date)}`} className="rounded-md p-1 text-fg-subtle hover:bg-surface-hover hover:text-fg cursor-pointer">
          <Plus className="size-3.5" />
        </button>
      </header>
      <div className="mx-3 mt-2 flex items-center gap-2">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-surface-active" title={`${formatMinutes(load)} sur ${formatMinutes(capacity)}`}>
          <div className={cn("h-full rounded-full", load > capacity ? "bg-danger" : pct > 80 ? "bg-warning" : "bg-accent/70")} style={{ width: `${pct}%` }} />
        </div>
        <span className={cn("text-[10px] tabular-nums", load > capacity ? "text-danger" : "text-fg-subtle")}>{formatMinutes(load)}</span>
      </div>
      <div className="flex flex-1 flex-col gap-0.5 p-1.5">
        {tasks.map((t) => (
          <DraggableTask key={t.id} task={t} today={today} />
        ))}
        {tasks.length === 0 && <p className="m-auto py-4 text-[11px] text-fg-subtle">Glisse une tâche ici</p>}
      </div>
    </section>
  );
}

function DraggableTask({ task, today }: { task: TaskWithProject; today: string }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: task.id });
  return (
    <div
      ref={setNodeRef}
      style={transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined}
      className={cn("relative flex items-start rounded-lg", isDragging && "z-10 bg-surface shadow-pop ring-1 ring-accent/40")}
    >
      <button {...listeners} {...attributes} aria-label={`Déplacer « ${task.title} »`} className="mt-2.5 cursor-grab touch-none px-0.5 text-fg-subtle/60 hover:text-fg-muted active:cursor-grabbing">
        <GripVertical className="size-3.5" />
      </button>
      <div className="min-w-0 flex-1">
        <TaskRow task={task} today={today} />
      </div>
    </div>
  );
}
