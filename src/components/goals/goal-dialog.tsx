"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2, Plus, Trash2 } from "lucide-react";
import type { GoalWithProgress } from "@/server/services/goals";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Select } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useUrlFilters } from "@/lib/use-url-filters";
import { createGoalAction, deleteGoalAction, getGoalProjectsAction, restoreGoalAction, updateGoalAction } from "@/app/actions/goals";

/** Bouton « Nouvel objectif », qui s'ouvre aussi depuis un lien ?new=1. */
export function NewGoalButton() {
  const { params, set } = useUrlFilters();
  const [open, setOpen] = useState(false);
  const wantsNew = params.get("new") === "1";
  const opened = useRef(false);
  useEffect(() => {
    if (!wantsNew) opened.current = false;
    else if (!opened.current) {
      opened.current = true;
      setOpen(true);
      set({ new: null });
    }
  }, [wantsNew, set]);
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}><Plus /> Nouvel objectif</Button>
      <GoalDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

export function GoalDialog({ goal, open, onOpenChange }: { goal?: GoalWithProgress; open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContent title={goal ? "Modifier l'objectif" : "Nouvel objectif"}>
          <GoalForm goal={goal} onDone={() => onOpenChange(false)} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function GoalForm({ goal, onDone }: { goal?: GoalWithProgress; onDone: () => void }) {
  const [projects, setProjects] = useState<{ id: string; name: string }[] | null>(null);
  const [projectId, setProjectId] = useState(goal?.projectId ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => {
    getGoalProjectsAction().then((r) => r.ok && setProjects(r.data!));
  }, []);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const str = (k: string) => String(f.get(k) ?? "").trim() || null;
    const payload = {
      title: str("title") ?? "",
      description: str("description"),
      horizon: f.get("horizon") as GoalWithProgress["horizon"],
      dueDate: str("dueDate"),
      projectId: projectId || null,
    };
    setError(null);
    start(async () => {
      const r = goal ? await updateGoalAction(goal.id, payload) : await createGoalAction(payload, String(f.get("steps") ?? "").split("\n"));
      if (!r.ok) return setError(r.error);
      toast.success(goal ? "Objectif mis à jour" : "Objectif créé");
      onDone();
    });
  };
  const remove = () => {
    onDone();
    void deleteGoalAction(goal!.id).then((r) => {
      if (!r.ok) toast.error(r.error);
      else toast("Objectif supprimé", { description: goal!.title, duration: 8000, action: { label: "Annuler", onClick: () => void restoreGoalAction(goal!.id) } });
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Field label="Titre">
        <Input name="title" defaultValue={goal?.title} required maxLength={300} autoFocus={!goal} placeholder="ex. Décrocher mon premier emploi à l'étranger" />
      </Field>
      <Field label="Description" hint="Pourquoi c'est important, et comment tu sauras que c'est atteint">
        <Textarea name="description" rows={2} defaultValue={goal?.description ?? ""} maxLength={10000} />
      </Field>
      {!goal && (
        <Field label="Étapes" hint="Une étape par ligne. Tu pourras en ajouter plus tard.">
          <Textarea name="steps" rows={4} maxLength={5000} placeholder={"Refaire mon CV\nContacter 10 entreprises\nPasser 3 entretiens"} />
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Horizon">
          <Select name="horizon" defaultValue={goal?.horizon ?? "medium"}>
            <option value="short">Court terme (moins de 3 mois)</option>
            <option value="medium">Moyen terme (3 à 12 mois)</option>
            <option value="long">Long terme (plus d&apos;un an)</option>
          </Select>
        </Field>
        <Field label="Échéance">
          <Input type="date" name="dueDate" defaultValue={goal?.dueDate ?? ""} />
        </Field>
        <Field label="Projet lié" className="col-span-2">
          <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">Aucun</option>
            {goal?.projectId && !projects?.some((p) => p.id === goal.projectId) && <option value={goal.projectId}>{goal.projectName ?? "Projet actuel"}</option>}
            {projects?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
      </div>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p>}
      <div className="flex items-center justify-between gap-2 border-t border-border pt-4">
        {goal ? <Button type="button" variant="ghost" size="sm" onClick={remove} className="text-danger hover:text-danger"><Trash2 /> Supprimer</Button> : <span />}
        <div className="flex gap-2">
          <Button type="button" onClick={onDone}>Annuler</Button>
          <Button type="submit" variant="primary" disabled={pending}>{pending && <Loader2 className="animate-spin" />}{goal ? "Enregistrer" : "Créer l'objectif"}</Button>
        </div>
      </div>
    </form>
  );
}
