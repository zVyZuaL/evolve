"use client";

import { createContext, useCallback, useContext, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { CalendarPlus, History, Loader2, Trash2 } from "lucide-react";
import type { TaskWithProject } from "@/server/services/tasks";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Select } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { PRIORITY, type PriorityKey } from "@/config/labels";
import { describeRRule } from "@/lib/recurrence";
import { formatMinutes } from "@/lib/dates";
import { useEventEditor } from "@/components/calendar/event-editor";
import { RECURRENCE_PRESETS } from "./recurrence";
import { describeActivity } from "@/lib/activity";
import {
  createTaskAction,
  deleteTaskAction,
  getTaskEditorOptionsAction,
  getTaskHistoryAction,
  restoreTaskAction,
  updateTaskAction,
} from "@/app/actions/tasks";

type EditableTask = Pick<
  TaskWithProject,
  "id" | "title" | "description" | "priority" | "status" | "dueDate" | "scheduledDate" | "projectId" | "category" | "estimateMinutes" | "recurrence"
>;
type Defaults = Partial<Omit<EditableTask, "id">>;
type Options = { projects: { id: string; name: string; color: string | null }[]; categories: string[]; today: string };

const Ctx = createContext<{ openTask: (task: EditableTask) => void; newTask: (defaults?: Defaults) => void } | null>(null);

export function useTaskEditor() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useTaskEditor doit être utilisé dans TaskEditorProvider");
  return c;
}

/** Éditeur de tâche global : création et modification de tous les champs, depuis n'importe quelle page. */
export function TaskEditorProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{ task?: EditableTask; defaults?: Defaults; key: number } | null>(null);
  const openTask = useCallback((task: EditableTask) => setState({ task, key: Date.now() }), []);
  const newTask = useCallback((defaults?: Defaults) => setState({ defaults, key: Date.now() }), []);

  return (
    <Ctx value={{ openTask, newTask }}>
      {children}
      <Dialog open={state !== null} onOpenChange={(o) => !o && setState(null)}>
        {state && (
          <DialogContent title={state.task ? "Modifier la tâche" : "Nouvelle tâche"}>
            <TaskForm key={state.key} task={state.task} defaults={state.defaults} onDone={() => setState(null)} />
          </DialogContent>
        )}
      </Dialog>
    </Ctx>
  );
}

const ESTIMATES = [5, 10, 15, 30, 45, 60, 90, 120, 180, 240, 360, 480];

function TaskForm({ task, defaults, onDone }: { task?: EditableTask; defaults?: Defaults; onDone: () => void }) {
  const init = { ...defaults, ...task };
  const events = useEventEditor();
  const [options, setOptions] = useState<Options | null>(null);
  const [history, setHistory] = useState<{ action: string; createdAt: Date; changes: Record<string, unknown> | null }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [recurrence, setRecurrence] = useState(init.recurrence ?? "");

  useEffect(() => {
    getTaskEditorOptionsAction().then((r) => r.ok && setOptions(r.data!));
  }, []);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const str = (k: string) => {
      const v = String(f.get(k) ?? "").trim();
      return v === "" ? null : v;
    };
    const payload = {
      title: String(f.get("title") ?? ""),
      description: str("description"),
      priority: f.get("priority") as PriorityKey,
      status: f.get("status") as EditableTask["status"],
      dueDate: str("dueDate"),
      scheduledDate: str("scheduledDate"),
      projectId: str("projectId"),
      category: str("category"),
      estimateMinutes: str("estimateMinutes") ? Number(f.get("estimateMinutes")) : null,
      recurrence: recurrence || null,
    };
    setError(null);
    start(async () => {
      const r = task ? await updateTaskAction(task.id, payload) : await createTaskAction(payload);
      if (!r.ok) return setError(r.error);
      toast.success(task ? "Tâche mise à jour" : "Tâche créée");
      onDone();
    });
  };

  const remove = () => {
    if (!task) return;
    toast("Tâche supprimée", { description: task.title, duration: 8000, action: { label: "Annuler", onClick: () => void restoreTaskAction(task.id) } });
    onDone();
    void deleteTaskAction(task.id);
  };

  const recurrenceKnown = RECURRENCE_PRESETS.some((p) => p.value === recurrence);

  // Les listes (projets, catégories) doivent être chargées avant d'afficher les champs non contrôlés,
  // sinon la valeur actuelle du projet serait perdue.
  if (!options) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-fg-subtle">
        <Loader2 className="size-4 animate-spin" /> Chargement…
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Field label="Titre">
        <Input name="title" defaultValue={init.title ?? ""} required maxLength={300} autoFocus placeholder="Que faut-il faire ?" />
      </Field>
      <Field label="Description">
        <Textarea name="description" rows={3} defaultValue={init.description ?? ""} placeholder="Détails, liens, contexte…" maxLength={10000} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Priorité">
          <Select name="priority" defaultValue={init.priority ?? "medium"}>
            {(Object.keys(PRIORITY) as PriorityKey[]).map((k) => (
              <option key={k} value={k}>{PRIORITY[k].label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Statut">
          <Select name="status" defaultValue={init.status ?? "todo"}>
            <option value="todo">À faire</option>
            <option value="in_progress">En cours</option>
            <option value="done">Terminée</option>
            <option value="cancelled">Annulée</option>
          </Select>
        </Field>
        <Field label="Échéance" hint="Date limite">
          <Input type="date" name="dueDate" defaultValue={init.dueDate ?? ""} />
        </Field>
        <Field label="Planifiée le" hint="Jour où tu comptes la faire">
          <Input type="date" name="scheduledDate" defaultValue={init.scheduledDate ?? ""} />
        </Field>
        <Field label="Projet">
          <Select name="projectId" defaultValue={init.projectId ?? ""}>
            <option value="">Sans projet</option>
            {options?.projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
            {/* Projet terminé ou non chargé : on garde la valeur actuelle */}
            {init.projectId && options && !options.projects.some((p) => p.id === init.projectId) && <option value={init.projectId}>Projet actuel</option>}
          </Select>
        </Field>
        <Field label="Catégorie">
          <Input name="category" defaultValue={init.category ?? ""} list="task-categories" placeholder="ex. Admin, Sport…" maxLength={60} />
          <datalist id="task-categories">
            {options?.categories.map((c) => <option key={c} value={c} />)}
          </datalist>
        </Field>
        <Field label="Temps estimé">
          <Select name="estimateMinutes" defaultValue={init.estimateMinutes ? String(init.estimateMinutes) : ""}>
            <option value="">Non estimé</option>
            {init.estimateMinutes && !ESTIMATES.includes(init.estimateMinutes) && <option value={init.estimateMinutes}>{formatMinutes(init.estimateMinutes)}</option>}
            {ESTIMATES.map((m) => (
              <option key={m} value={m}>{formatMinutes(m)}</option>
            ))}
          </Select>
        </Field>
        <Field label="Répétition">
          <Select value={recurrence} onChange={(e) => setRecurrence(e.target.value)}>
            {!recurrenceKnown && <option value={recurrence}>{describeRRule(recurrence)}</option>}
            {RECURRENCE_PRESETS.map((p) => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </Select>
        </Field>
      </div>

      {task && (task.status === "todo" || task.status === "in_progress") && (
        <Button
          type="button"
          size="sm"
          className="self-start"
          onClick={() => {
            onDone();
            events.newEvent({ kind: "time_block", taskId: task.id });
          }}
        >
          <CalendarPlus /> Réserver un créneau
        </Button>
      )}

      {task && (
        <div>
          <button
            type="button"
            onClick={() =>
              history
                ? setHistory(null)
                : getTaskHistoryAction(task.id).then((r) => r.ok && setHistory(r.data!))
            }
            className="flex items-center gap-1.5 text-xs text-fg-subtle hover:text-fg-muted cursor-pointer"
          >
            <History className="size-3.5" /> {history ? "Masquer l'historique" : "Voir l'historique"}
          </button>
          {history && (
            <ul className="mt-2 max-h-40 overflow-y-auto rounded-lg border border-border bg-bg-subtle p-2 text-[11px] text-fg-muted">
              {history.map((h, i) => (
                <li key={i} className="flex gap-2 py-0.5">
                  <span className="shrink-0 text-fg-subtle">{new Date(h.createdAt).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}</span>
                  <span>{describeActivity(h.action, h.changes)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
          {error}
        </p>
      )}

      <div className="flex items-center justify-between gap-2 border-t border-border pt-4">
        {task ? (
          <Button type="button" variant="ghost" size="sm" onClick={remove} className="text-danger hover:text-danger">
            <Trash2 /> Supprimer
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" onClick={onDone}>Annuler</Button>
          <Button type="submit" variant="primary" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            {task ? "Enregistrer" : "Créer la tâche"}
          </Button>
        </div>
      </div>
    </form>
  );
}
