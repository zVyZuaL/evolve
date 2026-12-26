"use client";

import { createContext, useCallback, useContext, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, Loader2, Repeat, Trash2 } from "lucide-react";
import type { EventView } from "@/lib/calendar";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Select } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { RECURRENCE_PRESETS } from "@/components/tasks/recurrence";
import { EVENT_KIND } from "@/config/labels";
import { buildRule, describeRRule, parseRRule } from "@/lib/recurrence";
import { formatDayShort, minutesToTime, timeToMinutes } from "@/lib/dates";
import {
  createEventAction,
  deleteEventAction,
  getEventEditorOptionsAction,
  restoreEventAction,
  setOccurrenceExcludedAction,
  updateEventAction,
} from "@/app/actions/events";
import { setTaskDoneAction } from "@/app/actions/tasks";

type Kind = EventView["kind"];
export type EventDefaults = { kind?: Kind; taskId?: string; date?: string; startTime?: string; endTime?: string; allDay?: boolean };
type Options = NonNullable<Extract<Awaited<ReturnType<typeof getEventEditorOptionsAction>>, { ok: true }>["data"]>;

const Ctx = createContext<{ openEvent: (event: EventView) => void; newEvent: (defaults?: EventDefaults) => void } | null>(null);

export function useEventEditor() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useEventEditor doit être utilisé dans EventEditorProvider");
  return c;
}

/** Éditeur d'événement global : rendez-vous, créneaux de travail et échéances, depuis n'importe quelle page. */
export function EventEditorProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{ event?: EventView; defaults?: EventDefaults; key: number } | null>(null);
  const openEvent = useCallback((event: EventView) => setState({ event, key: Date.now() }), []);
  const newEvent = useCallback((defaults?: EventDefaults) => setState({ defaults, key: Date.now() }), []);
  return (
    <Ctx value={{ openEvent, newEvent }}>
      {children}
      <Dialog open={state !== null} onOpenChange={(o) => !o && setState(null)}>
        {state && (
          <DialogContent title={state.event ? "Modifier l'événement" : "Nouvel événement"}>
            <EventLoader key={state.key} event={state.event} defaults={state.defaults} onDone={() => setState(null)} />
          </DialogContent>
        )}
      </Dialog>
    </Ctx>
  );
}

type FormProps = { event?: EventView; defaults?: EventDefaults; onDone: () => void };

function EventLoader(props: FormProps) {
  const [options, setOptions] = useState<Options | null>(null);
  const [error, setError] = useState<string | null>(null);
  const taskId = props.event?.taskId ?? props.defaults?.taskId;
  useEffect(() => {
    getEventEditorOptionsAction(taskId).then((r) => (r.ok ? setOptions(r.data!) : setError(r.error)));
  }, [taskId]);
  if (error) return <p role="alert" className="py-10 text-center text-sm text-danger">{error}</p>;
  if (!options)
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-fg-subtle">
        <Loader2 className="size-4 animate-spin" /> Chargement…
      </div>
    );
  return <EventForm {...props} options={options} />;
}

function EventForm({ event, defaults, onDone, options }: FormProps & { options: Options }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const firstTask = options.tasks.find((t) => t.id === defaults?.taskId);
  const rule = event?.recurrence ? buildRule(event.recurrence) : "";
  const [v, setV] = useState({
    title: event?.title ?? firstTask?.title ?? "",
    kind: event?.kind ?? defaults?.kind ?? ("appointment" as Kind),
    taskId: event?.taskId ?? defaults?.taskId ?? "",
    allDay: event?.allDay ?? defaults?.allDay ?? false,
    date: event?.seriesStart ?? defaults?.date ?? options.slot.date,
    endDate: event?.allDay ? event.lastDay : "",
    startTime: event && !event.allDay ? minutesToTime(event.startMin) : (defaults?.startTime ?? (defaults?.date ? "09:00" : options.slot.startTime)),
    endTime: event && !event.allDay ? minutesToTime(event.endMin) : (defaults?.endTime ?? (defaults?.date ? "10:00" : options.slot.endTime)),
    recurrence: rule,
    until: (event?.recurrence && parseRRule(event.recurrence)?.until) || "",
  });
  const patch = (p: Partial<typeof v>) => setV((x) => ({ ...x, ...p }));

  // Décaler le début garde la durée
  const setStart = (startTime: string) => {
    if (!startTime) return;
    const length = (timeToMinutes(v.endTime) - timeToMinutes(v.startTime) + 1440) % 1440;
    patch({ startTime, endTime: minutesToTime(timeToMinutes(startTime) + length) });
  };
  const setTask = (taskId: string) => {
    const t = options.tasks.find((x) => x.id === taskId);
    const previous = options.tasks.find((x) => x.id === v.taskId);
    patch({
      taskId,
      ...(t && (!v.title || v.title === previous?.title) ? { title: t.title } : {}),
      ...(t?.estimateMinutes && !event ? { endTime: minutesToTime(timeToMinutes(v.startTime) + t.estimateMinutes) } : {}),
    });
  };

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const str = (k: string) => String(f.get(k) ?? "").trim() || null;
    const payload = {
      title: v.title,
      kind: v.kind,
      allDay: v.allDay,
      date: v.date,
      endDate: v.allDay && v.endDate ? v.endDate : null,
      startTime: v.allDay ? null : v.startTime,
      endTime: v.allDay ? null : v.endTime,
      recurrence: v.recurrence || null,
      until: v.recurrence && v.until ? v.until : null,
      taskId: v.kind === "time_block" ? v.taskId || null : null,
      projectId: str("projectId"),
      location: str("location"),
      description: str("description"),
    };
    setError(null);
    start(async () => {
      const r = event ? await updateEventAction(event.id, payload) : await createEventAction(payload);
      if (!r.ok) return setError(r.error);
      toast.success(event ? "Événement mis à jour" : payload.kind === "time_block" ? "Créneau réservé" : "Événement ajouté", { description: `${v.title}, ${formatDayShort(v.date)}` });
      onDone();
    });
  };

  /** Ferme tout de suite et propose d'annuler. */
  const undoable = (message: string, act: () => ReturnType<typeof deleteEventAction>, undo: () => unknown) => {
    onDone();
    void act().then((r) => {
      if (!r.ok) toast.error(r.error);
      else toast(message, { description: event!.title, duration: 8000, action: { label: "Annuler", onClick: () => void undo() } });
    });
  };
  const remove = () => undoable(event!.recurrence ? "Série supprimée" : "Événement supprimé", () => deleteEventAction(event!.id), () => restoreEventAction(event!.id));
  const removeOne = () =>
    undoable(`Retiré le ${formatDayShort(event!.day)}`, () => setOccurrenceExcludedAction(event!.id, event!.day, true), () => setOccurrenceExcludedAction(event!.id, event!.day, false));
  const completeTask = () =>
    start(async () => {
      const r = await setTaskDoneAction(event!.taskId!, true);
      if (!r.ok) return setError(r.error);
      toast.success("Tâche terminée", { description: event!.taskTitle ?? undefined });
      onDone();
    });

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Segmented
        label="Type d'événement"
        value={v.kind}
        onChange={(kind) => patch({ kind })}
        options={(Object.keys(EVENT_KIND) as Kind[]).map((k) => ({ value: k, label: EVENT_KIND[k].label }))}
        className="self-start"
      />
      {event?.recurrence && (
        <p className="flex items-start gap-2 rounded-lg border border-border bg-bg-subtle px-3 py-2 text-xs text-fg-muted">
          <Repeat className="mt-0.5 size-3.5 shrink-0" /> Cet événement se répète : les changements s&apos;appliquent à toute la série.
        </p>
      )}
      {v.kind === "time_block" && (
        <Field label="Tâche" hint="La tâche sera planifiée ce jour-là">
          <Select value={v.taskId} onChange={(e) => setTask(e.target.value)}>
            <option value="">Aucune tâche liée</option>
            {options.tasks.map((t) => (
              <option key={t.id} value={t.id}>{t.title}</option>
            ))}
          </Select>
        </Field>
      )}
      <Field label="Titre">
        <Input value={v.title} onChange={(e) => patch({ title: e.target.value })} required maxLength={300} autoFocus={!event} placeholder={v.kind === "time_block" ? "Sur quoi vas-tu travailler ?" : "ex. Réunion sponsors"} />
      </Field>
      <label className="flex items-center gap-2 text-xs font-medium text-fg-muted">
        <input type="checkbox" checked={v.allDay} onChange={(e) => patch({ allDay: e.target.checked })} className="size-4 accent-[var(--accent)]" /> Toute la journée
      </label>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label={event?.recurrence ? "Première date" : "Date"} className={v.allDay ? undefined : "col-span-2 sm:col-span-1"}>
          <Input type="date" value={v.date} onChange={(e) => patch({ date: e.target.value })} required />
        </Field>
        {v.allDay ? (
          <Field label="Dernier jour">
            <Input type="date" value={v.endDate} min={v.date} onChange={(e) => patch({ endDate: e.target.value })} />
          </Field>
        ) : (
          <>
            <Field label="Début">
              <Input type="time" value={v.startTime} onChange={(e) => setStart(e.target.value)} required />
            </Field>
            <Field label="Fin" hint={v.endTime < v.startTime ? "Le lendemain" : undefined}>
              <Input type="time" value={v.endTime} onChange={(e) => patch({ endTime: e.target.value })} required />
            </Field>
          </>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Répétition">
          <Select value={v.recurrence} onChange={(e) => patch({ recurrence: e.target.value })}>
            {!RECURRENCE_PRESETS.some((p) => p.value === v.recurrence) && <option value={v.recurrence}>{describeRRule(v.recurrence)}</option>}
            {RECURRENCE_PRESETS.map((p) => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </Select>
        </Field>
        {v.recurrence ? (
          <Field label="Jusqu'au" hint="Vide : sans fin">
            <Input type="date" value={v.until} min={v.date} onChange={(e) => patch({ until: e.target.value })} />
          </Field>
        ) : (
          <span />
        )}
        <Field label="Projet">
          <Select name="projectId" defaultValue={event?.projectId ?? ""}>
            <option value="">{v.kind === "time_block" && v.taskId ? "Celui de la tâche" : "Sans projet"}</option>
            {options.projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
            {event?.projectId && !options.projects.some((p) => p.id === event.projectId) && <option value={event.projectId}>{event.projectName ?? "Projet actuel"}</option>}
          </Select>
        </Field>
        <Field label="Lieu">
          <Input name="location" defaultValue={event?.location ?? ""} maxLength={200} placeholder="Adresse, lien visio…" />
        </Field>
      </div>
      <Field label="Notes">
        <Textarea name="description" rows={2} defaultValue={event?.description ?? ""} maxLength={10000} />
      </Field>

      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p>}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
        <div className="flex flex-wrap gap-1">
          {event?.recurrence && (
            <Button type="button" variant="ghost" size="sm" onClick={removeOne}>
              Retirer le {formatDayShort(event.day)}
            </Button>
          )}
          {event && (
            <Button type="button" variant="ghost" size="sm" onClick={remove} className="text-danger hover:text-danger">
              <Trash2 /> {event.recurrence ? "Supprimer la série" : "Supprimer"}
            </Button>
          )}
          {event?.taskId && event.taskDone === false && (
            <Button type="button" variant="ghost" size="sm" onClick={completeTask} disabled={pending}>
              <Check /> Tâche terminée
            </Button>
          )}
        </div>
        <div className="ml-auto flex gap-2">
          <Button type="button" onClick={onDone}>Annuler</Button>
          <Button type="submit" variant="primary" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            {event ? "Enregistrer" : v.kind === "time_block" ? "Réserver" : "Ajouter"}
          </Button>
        </div>
      </div>
    </form>
  );
}
