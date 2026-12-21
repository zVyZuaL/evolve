"use client";

import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { DndContext, KeyboardSensor, PointerSensor, closestCorners, pointerWithin, useDraggable, useDroppable, useSensor, useSensors, type CollisionDetection, type DragEndEvent } from "@dnd-kit/core";

// Priorité à ce qui est sous le pointeur, sinon le plus proche
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args).filter((h) => h.id !== args.active.id);
  return hits.length ? hits : closestCorners(args);
};
import type { ProjectWithProgress } from "@/server/services/projects";
import { PROJECT_STATUS } from "@/config/labels";
import { cn } from "@/lib/utils";
import { moveProjectAction } from "@/app/actions/projects";
import { ProjectCard } from "./project-card";

type Status = keyof typeof PROJECT_STATUS;
const COLUMNS: Status[] = ["todo", "in_progress", "paused", "done"];
const DOT: Record<Status, string> = { todo: "bg-fg-subtle", in_progress: "bg-info", paused: "bg-warning", done: "bg-success" };

export function ProjectKanban({ projects, today }: { projects: ProjectWithProgress[]; today: string }) {
  const [local, setLocal] = useState<{ base: ProjectWithProgress[]; items: ProjectWithProgress[] }>({ base: projects, items: projects });
  // Resynchronise quand le serveur renvoie de nouvelles données
  const items = local.base === projects ? local.items : projects;
  if (local.base !== projects) setLocal({ base: projects, items: projects });
  const [, start] = useTransition();
  // Empêche l'ouverture de la fiche quand on relâche une carte après un glisser
  const dragging = useRef(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));

  const onDragEnd = (e: DragEndEvent) => {
    const id = String(e.active.id);
    const overId = e.over?.id ? String(e.over.id) : null;
    if (!overId) return;
    const moving = items.find((p) => p.id === id);
    if (!moving) return;
    // Déposé sur une colonne ou sur une carte
    const overProject = items.find((p) => p.id === overId);
    const status = (overProject ? overProject.status : overId) as Status;
    const column = items.filter((p) => p.status === status && p.id !== id);
    const index = overProject ? column.findIndex((p) => p.id === overProject.id) : column.length;
    if (moving.status === status && overProject?.id === id) return;
    const next = [...items.filter((p) => p.id !== id)];
    const updated = { ...moving, status, progress: status === "done" ? 100 : moving.totalTasks ? Math.round((moving.doneTasks / moving.totalTasks) * 100) : 0 };
    const insertAt = overProject ? next.findIndex((p) => p.id === overProject.id) : next.length;
    next.splice(insertAt, 0, updated);
    setLocal({ base: projects, items: next });
    start(async () => {
      const r = await moveProjectAction(id, status, index);
      if (!r.ok) {
        toast.error(r.error);
        setLocal({ base: projects, items: projects });
      } else if (moving.status !== status) toast(`« ${moving.name} » → ${PROJECT_STATUS[status]}`);
    });
  };

  return (
    <DndContext sensors={sensors} collisionDetection={collision} onDragStart={() => (dragging.current = true)} onDragEnd={(e) => { onDragEnd(e); setTimeout(() => (dragging.current = false), 50); }} onDragCancel={() => setTimeout(() => (dragging.current = false), 50)}>
      <div
        className="grid gap-3 md:grid-cols-2 xl:grid-cols-4"
        onClickCapture={(e) => {
          if (dragging.current) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        {COLUMNS.map((s) => (
          <Column key={s} status={s} projects={items.filter((p) => p.status === s)} today={today} />
        ))}
      </div>
    </DndContext>
  );
}

function Column({ status, projects, today }: { status: Status; projects: ProjectWithProgress[]; today: string }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section
      ref={setNodeRef}
      aria-label={PROJECT_STATUS[status]}
      className={cn("flex min-h-48 flex-col gap-2 rounded-xl border p-2 transition-colors", isOver ? "border-accent/60 bg-accent-soft" : "border-border bg-surface/40")}
    >
      <header className="flex items-center gap-2 px-1.5 pt-1 text-xs font-medium text-fg-muted">
        <span className={cn("size-2 rounded-full", DOT[status])} />
        {PROJECT_STATUS[status]}
        <span className="text-fg-subtle">{projects.length}</span>
      </header>
      {projects.map((p) => (
        <DraggableCard key={p.id} p={p} today={today} />
      ))}
      {projects.length === 0 && <p className="m-auto py-6 text-[11px] text-fg-subtle">Glisse un projet ici</p>}
    </section>
  );
}

function DraggableCard({ p, today }: { p: ProjectWithProgress; today: string }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: p.id });
  const drop = useDroppable({ id: p.id });
  return (
    <div
      ref={(el) => {
        setNodeRef(el);
        drop.setNodeRef(el);
      }}
      {...listeners}
      {...attributes}
      aria-roledescription="Projet déplaçable"
      style={transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined}
      className={cn("touch-manipulation", isDragging && "relative z-20 rotate-1 opacity-90 shadow-pop", drop.isOver && !isDragging && "border-t-2 border-accent")}
    >
      <ProjectCard p={p} today={today} />
    </div>
  );
}
