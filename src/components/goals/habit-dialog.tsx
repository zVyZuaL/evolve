"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Archive, Loader2, Plus } from "lucide-react";
import type { Habit } from "@/server/services/habits";
import { HABIT_ICONS } from "@/components/dashboard/habits-card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Select } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { HABIT_FREQUENCY } from "@/config/labels";
import { cn } from "@/lib/utils";
import { createHabitAction, setHabitArchivedAction, updateHabitAction } from "@/app/actions/habits";

const ICON_LABEL: Record<string, string> = { dumbbell: "Sport", "book-open": "Lecture", languages: "Langues", laptop: "Travail", camera: "Création", "graduation-cap": "Apprentissage", circle: "Autre" };

export function NewHabitButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}><Plus /> Nouvelle habitude</Button>
      <HabitDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

export function HabitDialog({ habit, open, onOpenChange }: { habit?: Habit; open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContent title={habit ? "Modifier l'habitude" : "Nouvelle habitude"}>
          <HabitForm habit={habit} onDone={() => onOpenChange(false)} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function HabitForm({ habit, onDone }: { habit?: Habit; onDone: () => void }) {
  const [icon, setIcon] = useState(habit?.icon ?? "circle");
  const [frequency, setFrequency] = useState<Habit["frequency"]>(habit?.frequency ?? "daily");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const payload = { name: String(f.get("name") ?? ""), icon, frequency, target: frequency === "daily" ? 1 : Number(f.get("target")) };
    setError(null);
    start(async () => {
      const r = habit ? await updateHabitAction(habit.id, payload) : await createHabitAction(payload);
      if (!r.ok) return setError(r.error);
      toast.success(habit ? "Habitude mise à jour" : "Habitude ajoutée");
      onDone();
    });
  };
  const archive = () => {
    onDone();
    void setHabitArchivedAction(habit!.id, true).then((r) => {
      if (!r.ok) toast.error(r.error);
      else toast("Habitude arrêtée, historique conservé", { description: habit!.name, duration: 8000, action: { label: "Annuler", onClick: () => void setHabitArchivedAction(habit!.id, false) } });
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Field label="Nom">
        <Input name="name" defaultValue={habit?.name} required maxLength={100} autoFocus={!habit} placeholder="ex. Lire 20 minutes" />
      </Field>
      <div role="radiogroup" aria-label="Icône" className="flex flex-wrap gap-1.5">
        {Object.entries(HABIT_ICONS).map(([key, Icon]) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={icon === key}
            aria-label={ICON_LABEL[key] ?? key}
            title={ICON_LABEL[key]}
            onClick={() => setIcon(key)}
            className={cn("flex size-9 items-center justify-center rounded-lg border cursor-pointer", icon === key ? "border-accent bg-accent-soft text-fg" : "border-border text-fg-muted hover:border-border-strong")}
          >
            <Icon className="size-4" />
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Rythme">
          <Select value={frequency} onChange={(e) => setFrequency(e.target.value as Habit["frequency"])}>
            {Object.entries(HABIT_FREQUENCY).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </Select>
        </Field>
        {frequency !== "daily" && (
          <Field label={frequency === "weekly" ? "Fois par semaine" : "Fois par mois"}>
            <Input key={frequency} type="number" name="target" min={1} max={frequency === "weekly" ? 7 : 31} defaultValue={habit?.frequency === frequency ? habit.target : frequency === "weekly" ? 3 : 4} required />
          </Field>
        )}
      </div>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p>}
      <div className="flex items-center justify-between gap-2 border-t border-border pt-4">
        {habit ? <Button type="button" variant="ghost" size="sm" onClick={archive}><Archive /> Arrêter</Button> : <span />}
        <div className="flex gap-2">
          <Button type="button" onClick={onDone}>Annuler</Button>
          <Button type="submit" variant="primary" disabled={pending}>{pending && <Loader2 className="animate-spin" />}{habit ? "Enregistrer" : "Ajouter"}</Button>
        </div>
      </div>
    </form>
  );
}
