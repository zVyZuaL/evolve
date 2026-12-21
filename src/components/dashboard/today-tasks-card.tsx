"use client";

import { useState } from "react";
import { CheckSquare, ChevronDown } from "lucide-react";
import type { TaskWithProject } from "@/server/services/tasks";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMinutes } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { TaskRow } from "@/components/tasks/task-row";
import { QuickAddTask } from "./quick-add-task";

export function TodayTasksCard({
  tasks,
  doneToday,
  today,
  focusFull,
  projects,
}: {
  tasks: TaskWithProject[];
  doneToday: TaskWithProject[];
  today: string;
  focusFull: boolean;
  projects: { id: string; name: string; color: string | null }[];
}) {
  const [showDone, setShowDone] = useState(false);
  const minutes = tasks.reduce((s, t) => s + (t.estimateMinutes ?? 0), 0);
  const overdue = tasks.filter((t) => t.dueDate && t.dueDate < today).length;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CheckSquare className="size-3.5" /> Tâches restantes
        </CardTitle>
        <span className="text-[11px] text-fg-subtle">
          {tasks.length} {tasks.length > 1 ? "tâches" : "tâche"}
          {minutes > 0 && ` · ${formatMinutes(minutes)}`}
          {overdue > 0 && <span className="text-danger"> · {overdue} en retard</span>}
        </span>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <QuickAddTask projects={projects} today={today} />
        <div className="flex flex-col gap-0.5">
          {tasks.length === 0 && (
            <p className="px-2 py-6 text-center text-[13px] text-fg-subtle">
              {doneToday.length ? "Tout est fait pour aujourd'hui. Bravo." : "Rien de prévu aujourd'hui. Ajoute ta première tâche ci-dessus."}
            </p>
          )}
          {tasks.map((t) => (
            <TaskRow key={t.id} task={t} today={today} canFocus={!focusFull} />
          ))}
        </div>
        {doneToday.length > 0 && (
          <div className="border-t border-border pt-2">
            <button
              onClick={() => setShowDone((v) => !v)}
              className="flex items-center gap-1.5 px-2 text-[11px] text-fg-subtle hover:text-fg-muted cursor-pointer"
              aria-expanded={showDone}
            >
              <ChevronDown className={cn("size-3 transition-transform", !showDone && "-rotate-90")} />
              {doneToday.length} terminée{doneToday.length > 1 ? "s" : ""} aujourd&apos;hui
            </button>
            {showDone && (
              <div className="mt-1 flex flex-col gap-0.5">
                {doneToday.map((t) => (
                  <TaskRow key={t.id} task={t} today={today} canFocus={false} />
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
