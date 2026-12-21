"use client";

import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { CalendarClock, Repeat, Star, Trash2, Clock } from "lucide-react";
import type { TaskWithProject } from "@/server/services/tasks";
import { TaskCheckbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Tooltip } from "@/components/ui/tooltip";
import { PRIORITY } from "@/config/labels";
import { addDays, formatMinutes, relativeDay, formatDayShort, weekday } from "@/lib/dates";
import { useTaskEditor } from "./task-editor";
import { cn } from "@/lib/utils";
import { deleteTaskAction, moveTaskToDateAction, restoreTaskAction, setFocusAction, setTaskDoneAction } from "@/app/actions/tasks";

export function TaskRow({
  task,
  today,
  focused = false,
  rank,
  canFocus = true,
  showProject = true,
}: {
  task: TaskWithProject;
  today: string;
  focused?: boolean;
  rank?: number;
  canFocus?: boolean;
  showProject?: boolean;
}) {
  const editor = useTaskEditor();
  const [pending, start] = useTransition();
  const [done, setDone] = useOptimistic(task.status === "done");
  const overdue = !done && task.dueDate !== null && task.dueDate < today;
  const p = PRIORITY[task.priority];

  const toggle = (v: boolean) =>
    start(async () => {
      setDone(v);
      const r = await setTaskDoneAction(task.id, v);
      if (!r.ok) toast.error(r.error);
      else if (v && r.data?.nextDue) toast.success("Tâche terminée", { description: `Prochaine occurrence : ${formatDayShort(r.data.nextDue)}` });
    });

  const focus = () =>
    start(async () => {
      const r = await setFocusAction(task.id, !focused);
      if (!r.ok) toast.error(r.error);
    });

  const moveTo = (date: string | null, label: string) => {
    toast(label, { description: task.title });
    start(async () => {
      const r = await moveTaskToDateAction(task.id, date);
      if (!r.ok) toast.error(r.error);
    });
  };

  // Retour immédiat (toast avec « Annuler ») sans attendre le rafraîchissement de la page
  const remove = () => {
    toast("Tâche supprimée", {
      description: task.title,
      duration: 8000,
      action: { label: "Annuler", onClick: () => void restoreTaskAction(task.id) },
    });
    start(async () => {
      const r = await deleteTaskAction(task.id);
      if (!r.ok) toast.error(r.error);
    });
  };

  return (
    <div
      className={cn(
        "group flex items-start gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-surface-hover",
        pending && "opacity-60",
      )}
    >
      {rank !== undefined && (
        <span className="mt-px w-3 shrink-0 text-center font-mono text-xs text-fg-subtle">{rank}</span>
      )}
      <div className="mt-px">
        <TaskCheckbox
          checked={done}
          onChange={toggle}
          disabled={pending}
          label={done ? `Rouvrir « ${task.title} »` : `Terminer « ${task.title} »`}
          tone={task.priority === "urgent" ? "danger" : task.priority === "high" ? "warning" : "accent"}
        />
      </div>
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => editor.openTask(task)}
          className={cn("block max-w-full truncate text-left text-[13px] leading-5 text-fg transition-colors hover:text-accent cursor-pointer", done && "text-fg-subtle line-through")}
        >
          {task.title}
        </button>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-fg-subtle">
          {showProject && task.projectName && (
            <span className="flex items-center gap-1.5">
              <span className="size-1.5 rounded-full" style={{ background: task.projectColor ?? "var(--fg-subtle)" }} />
              {task.projectName}
            </span>
          )}
          {task.scheduledDate && task.scheduledDate !== today && !(task.dueDate && task.dueDate === task.scheduledDate) && (
            <span className="flex items-center gap-1">
              <CalendarClock className="size-3" /> {relativeDay(task.scheduledDate, today)}
            </span>
          )}
          {task.status === "in_progress" && !done && <span className="text-info">En cours</span>}
          {task.category && <span>#{task.category}</span>}
          {task.dueDate && (
            <span className={cn(overdue && "font-medium text-danger")}>
              {overdue ? "En retard · " : ""}
              {relativeDay(task.dueDate, today)}
            </span>
          )}
          {task.estimateMinutes && (
            <span className="flex items-center gap-1">
              <Clock className="size-3" /> {formatMinutes(task.estimateMinutes)}
            </span>
          )}
          {task.recurrence && <Repeat className="size-3" aria-label="Tâche répétitive" />}
        </div>
      </div>
      {task.priority !== "medium" && task.priority !== "low" && !done && (
        <Badge tone={p.tone} className="mt-px hidden sm:inline-flex">
          {p.label}
        </Badge>
      )}
      {!done && (
        <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
          {canFocus && (
            <Tooltip content={focused ? "Retirer des priorités" : "Ajouter aux 3 priorités"} side="top">
              <button onClick={focus} disabled={pending} aria-label={focused ? "Retirer des priorités" : "Ajouter aux priorités"} className="rounded-md p-1 text-fg-subtle hover:bg-surface-active hover:text-warning cursor-pointer">
                <Star className={cn("size-3.5", focused && "fill-warning text-warning")} />
              </button>
            </Tooltip>
          )}
          <ScheduleMenu today={today} disabled={pending} onPick={moveTo} />
          <Tooltip content="Supprimer" side="top">
            <button onClick={remove} disabled={pending} aria-label="Supprimer" className="rounded-md p-1 text-fg-subtle hover:bg-surface-active hover:text-danger cursor-pointer">
              <Trash2 className="size-3.5" />
            </button>
          </Tooltip>
        </div>
      )}
    </div>
  );
}

function nextMonday(today: string) {
  const wd = weekday(today);
  return addDays(today, ((8 - wd) % 7) || 7);
}

/** Menu « Planifier » : déplacer la tâche à une autre date. */
function ScheduleMenu({ today, disabled, onPick }: { today: string; disabled: boolean; onPick: (date: string | null, label: string) => void }) {
  const item = "flex cursor-pointer items-center justify-between gap-6 rounded-lg px-2 py-1.5 text-[13px] text-fg-muted outline-none data-[highlighted]:bg-surface-active data-[highlighted]:text-fg";
  const monday = nextMonday(today);
  return (
    <DropdownMenu.Root>
      <Tooltip content="Planifier" side="top">
        <DropdownMenu.Trigger asChild disabled={disabled}>
          <button aria-label="Planifier" className="rounded-md p-1 text-fg-subtle hover:bg-surface-active hover:text-fg cursor-pointer data-[state=open]:bg-surface-active">
            <CalendarClock className="size-3.5" />
          </button>
        </DropdownMenu.Trigger>
      </Tooltip>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={4} className="z-50 min-w-52 rounded-xl border border-border bg-surface p-1 shadow-pop">
          <DropdownMenu.Item className={item} onSelect={() => onPick(today, "Planifiée aujourd'hui")}>
            Aujourd&apos;hui <span className="text-[11px] text-fg-subtle">{formatDayShort(today)}</span>
          </DropdownMenu.Item>
          <DropdownMenu.Item className={item} onSelect={() => onPick(addDays(today, 1), "Reportée à demain")}>
            Demain <span className="text-[11px] text-fg-subtle">{formatDayShort(addDays(today, 1))}</span>
          </DropdownMenu.Item>
          <DropdownMenu.Item className={item} onSelect={() => onPick(monday, "Reportée à lundi prochain")}>
            Lundi prochain <span className="text-[11px] text-fg-subtle">{formatDayShort(monday)}</span>
          </DropdownMenu.Item>
          <DropdownMenu.Item className={item} onSelect={() => onPick(addDays(today, 7), "Reportée d'une semaine")}>
            Dans une semaine <span className="text-[11px] text-fg-subtle">{formatDayShort(addDays(today, 7))}</span>
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <div className="px-2 py-1.5">
            <label className="flex items-center justify-between gap-2 text-[13px] text-fg-muted">
              Autre date
              <input
                type="date"
                aria-label="Choisir une date"
                min={today}
                onKeyDown={(e) => e.stopPropagation()}
                onChange={(e) => e.target.value && onPick(e.target.value, `Planifiée le ${formatDayShort(e.target.value)}`)}
                className="h-7 rounded-md border border-border bg-bg-subtle px-1.5 text-xs text-fg [color-scheme:dark]"
              />
            </label>
          </div>
          <DropdownMenu.Item className={item} onSelect={() => onPick(null, "Planification retirée")}>
            Sans date
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
