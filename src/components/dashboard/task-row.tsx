"use client";

import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { ArrowRight, Repeat, Star, Trash2, Clock } from "lucide-react";
import type { TaskWithProject } from "@/server/services/tasks";
import { TaskCheckbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Tooltip } from "@/components/ui/tooltip";
import { PRIORITY } from "@/config/labels";
import { formatMinutes, relativeDay, formatDayShort } from "@/lib/dates";
import { cn } from "@/lib/utils";
import {
  deleteTaskAction,
  postponeTaskAction,
  restoreTaskAction,
  setFocusAction,
  setTaskDoneAction,
} from "@/app/(app)/dashboard/actions";

export function TaskRow({
  task,
  today,
  focused = false,
  rank,
  canFocus = true,
}: {
  task: TaskWithProject;
  today: string;
  focused?: boolean;
  rank?: number;
  canFocus?: boolean;
}) {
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

  const postpone = () => {
    toast("Tâche reportée à demain", { description: task.title });
    start(async () => {
      const r = await postponeTaskAction(task.id);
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
        <p className={cn("truncate text-[13px] leading-5 text-fg transition-colors", done && "text-fg-subtle line-through")}>
          {task.title}
        </p>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-fg-subtle">
          {task.projectName && (
            <span className="flex items-center gap-1.5">
              <span className="size-1.5 rounded-full" style={{ background: task.projectColor ?? "var(--fg-subtle)" }} />
              {task.projectName}
            </span>
          )}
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
          <Tooltip content="Reporter à demain" side="top">
            <button onClick={postpone} disabled={pending} aria-label="Reporter à demain" className="rounded-md p-1 text-fg-subtle hover:bg-surface-active hover:text-fg cursor-pointer">
              <ArrowRight className="size-3.5" />
            </button>
          </Tooltip>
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
