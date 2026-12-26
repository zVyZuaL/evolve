"use client";

import { useOptimistic, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Pencil, Plus, RotateCcw, Trophy, X } from "lucide-react";
import type { GoalStep, GoalWithProgress } from "@/server/services/goals";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TaskCheckbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { relativeDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { addStepAction, deleteStepAction, updateGoalAction, updateStepAction } from "@/app/actions/goals";
import { GoalDialog } from "./goal-dialog";

export function GoalCard({ goal, today }: { goal: GoalWithProgress; today: string }) {
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  const active = goal.status === "active";
  const overdue = active && goal.dueDate !== null && goal.dueDate < today;
  const complete = goal.steps > 0 && goal.doneSteps === goal.steps;

  const setStatus = (status: GoalWithProgress["status"], message: string) =>
    start(async () => {
      const r = await updateGoalAction(goal.id, { status });
      if (!r.ok) return void toast.error(r.error);
      toast.success(message, { description: goal.title, action: { label: "Annuler", onClick: () => void updateGoalAction(goal.id, { status: goal.status }) } });
    });

  return (
    <Card className="flex flex-col gap-3 p-4" role="article" aria-label={goal.title}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-medium text-fg">{goal.title}</h3>
          {goal.description && <p className="mt-0.5 line-clamp-2 text-xs text-fg-subtle">{goal.description}</p>}
        </div>
        <Button variant="ghost" size="sm" onClick={() => setEditing(true)} aria-label={`Modifier « ${goal.title} »`} className="px-1.5"><Pencil /></Button>
      </div>
      {(goal.dueDate || goal.projectName) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {goal.dueDate && <Badge tone={overdue ? "danger" : "neutral"}>{overdue ? "En retard : " : "Échéance : "}{relativeDay(goal.dueDate, today)}</Badge>}
          {goal.projectName && (
            <Link href={`/projects/${goal.projectId}`} className="flex">
              <Badge><span className="size-1.5 rounded-full" style={{ background: goal.projectColor ?? "var(--fg-subtle)" }} /> {goal.projectName}</Badge>
            </Link>
          )}
        </div>
      )}
      <div>
        <div className="mb-1.5 flex justify-between text-[11px] text-fg-subtle">
          <span>{goal.steps ? `${goal.doneSteps} étape${goal.doneSteps > 1 ? "s" : ""} sur ${goal.steps}` : "Ajoute des étapes pour suivre ta progression"}</span>
          <span className="tabular-nums text-fg-muted">{goal.progress} %</span>
        </div>
        <Progress value={goal.progress} tone={goal.progress === 100 ? "success" : "accent"} />
      </div>
      {goal.stepList.length > 0 && (
        <ul className="flex flex-col">
          {goal.stepList.map((s) => <StepRow key={s.id} step={s} readOnly={!active} />)}
        </ul>
      )}
      {active && <AddStep goalId={goal.id} title={goal.title} />}
      <div className="mt-auto flex gap-1 border-t border-border pt-3">
        {active ? (
          <>
            <Button size="sm" variant={complete ? "primary" : "ghost"} disabled={pending} onClick={() => setStatus("achieved", "Objectif atteint, bravo !")}><Trophy /> Objectif atteint</Button>
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => setStatus("abandoned", "Objectif abandonné")}>Abandonner</Button>
          </>
        ) : (
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => setStatus("active", "Objectif repris")}><RotateCcw /> Reprendre</Button>
        )}
      </div>
      <GoalDialog goal={goal} open={editing} onOpenChange={setEditing} />
    </Card>
  );
}

function StepRow({ step, readOnly }: { step: GoalStep; readOnly: boolean }) {
  const [, start] = useTransition();
  const [done, setDone] = useOptimistic(step.done);
  const [editing, setEditing] = useState(false);
  const toggle = (v: boolean) =>
    start(async () => {
      setDone(v);
      const r = await updateStepAction(step.id, { done: v });
      if (!r.ok) toast.error(r.error);
    });
  const rename = (title: string) => {
    setEditing(false);
    if (!title.trim() || title.trim() === step.title) return;
    start(async () => {
      const r = await updateStepAction(step.id, { title });
      if (!r.ok) toast.error(r.error);
    });
  };
  const remove = () =>
    start(async () => {
      const r = await deleteStepAction(step.id);
      if (!r.ok) return void toast.error(r.error);
      toast("Étape supprimée", { description: step.title, action: { label: "Annuler", onClick: () => void addStepAction(step.goalId, { title: step.title, done: step.done, dueDate: step.dueDate }) } });
    });

  return (
    <li className="group flex items-center gap-2 rounded-md px-1 py-1 hover:bg-surface-hover">
      <fieldset disabled={readOnly} className="flex"><TaskCheckbox checked={done} onChange={toggle} label={step.title} /></fieldset>
      {editing ? (
        <input
          autoFocus
          defaultValue={step.title}
          aria-label="Titre de l'étape"
          maxLength={300}
          onBlur={(e) => rename(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") setEditing(false);
          }}
          className="min-w-0 flex-1 rounded bg-bg-subtle px-1 text-[13px] text-fg outline-none ring-1 ring-accent/60"
        />
      ) : (
        <button type="button" disabled={readOnly} onClick={() => setEditing(true)} title="Modifier l'étape" className={cn("min-w-0 flex-1 text-left text-[13px]", !readOnly && "cursor-text", done ? "text-fg-subtle line-through" : "text-fg")}>
          {step.title}
        </button>
      )}
      {!readOnly && (
        <button type="button" onClick={remove} aria-label={`Supprimer l'étape « ${step.title} »`} className="rounded p-1 text-fg-subtle hover:text-danger focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer">
          <X className="size-3.5" />
        </button>
      )}
    </li>
  );
}

function AddStep({ goalId, title }: { goalId: string; title: string }) {
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={form}
      onSubmit={(e) => {
        e.preventDefault();
        const step = String(new FormData(e.currentTarget).get("step") ?? "").trim();
        if (!step) return;
        start(async () => {
          const r = await addStepAction(goalId, { title: step });
          if (r.ok) form.current?.reset();
          else toast.error(r.error);
        });
      }}
      className={cn("flex items-center gap-2 px-1 text-fg-subtle", pending && "opacity-60")}
    >
      <Plus className="size-4 shrink-0" />
      <input name="step" aria-label={`Ajouter une étape à « ${title} »`} placeholder="Ajouter une étape" maxLength={300} className="h-7 min-w-0 flex-1 bg-transparent text-[13px] text-fg outline-none placeholder:text-fg-subtle focus-visible:outline-none" />
    </form>
  );
}
