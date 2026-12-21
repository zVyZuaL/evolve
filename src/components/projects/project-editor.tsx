"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Check, Loader2, Pencil, Plus } from "lucide-react";
import type { Project } from "@/server/services/projects";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Select } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { PRIORITY, PROJECT_CATEGORY, PROJECT_STATUS, type PriorityKey } from "@/config/labels";
import { cn } from "@/lib/utils";
import { createProjectAction, updateProjectAction } from "@/app/actions/projects";

export const PROJECT_COLORS = ["#7c6cff", "#4c9bf0", "#3fb97d", "#e5a23b", "#ef5b5b", "#e56bc4", "#3bc4c4", "#a0a0ab"];

type Editable = Pick<Project, "id" | "name" | "description" | "category" | "objective" | "startDate" | "dueDate" | "priority" | "status" | "color">;

export function ProjectForm({ project, onDone }: { project?: Editable; onDone: (id?: string) => void }) {
  const [color, setColor] = useState(project?.color ?? PROJECT_COLORS[0]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => (String(f.get(k) ?? "").trim() || null);
    const payload = {
      name: String(f.get("name") ?? ""),
      description: s("description"),
      objective: s("objective"),
      category: f.get("category") as Project["category"],
      status: f.get("status") as Project["status"],
      priority: f.get("priority") as PriorityKey,
      startDate: s("startDate"),
      dueDate: s("dueDate"),
      color,
    };
    setError(null);
    start(async () => {
      const r = project ? await updateProjectAction(project.id, payload) : await createProjectAction(payload);
      if (!r.ok) return setError(r.error);
      toast.success(project ? "Projet mis à jour" : "Projet créé");
      onDone(r.data && "id" in r.data ? r.data.id : project?.id);
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Field label="Nom">
        <Input name="name" required maxLength={200} defaultValue={project?.name ?? ""} autoFocus placeholder="ex. Compétition HAKI 2027" />
      </Field>
      <Field label="Objectif final" hint="À quoi reconnaîtras-tu que le projet est réussi ?">
        <Input name="objective" maxLength={2000} defaultValue={project?.objective ?? ""} />
      </Field>
      <Field label="Description">
        <Textarea name="description" rows={3} maxLength={20000} defaultValue={project?.description ?? ""} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Catégorie">
          <Select name="category" defaultValue={project?.category ?? "personal"}>
            {Object.entries(PROJECT_CATEGORY).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </Select>
        </Field>
        <Field label="Statut">
          <Select name="status" defaultValue={project?.status ?? "todo"}>
            {Object.entries(PROJECT_STATUS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </Select>
        </Field>
        <Field label="Date de début">
          <Input type="date" name="startDate" defaultValue={project?.startDate ?? ""} />
        </Field>
        <Field label="Échéance">
          <Input type="date" name="dueDate" defaultValue={project?.dueDate ?? ""} />
        </Field>
        <Field label="Priorité">
          <Select name="priority" defaultValue={project?.priority ?? "medium"}>
            {(Object.keys(PRIORITY) as PriorityKey[]).map((k) => (
              <option key={k} value={k}>{PRIORITY[k].label}</option>
            ))}
          </Select>
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-fg-muted">Couleur</span>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Couleur du projet">
            {PROJECT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={c === color}
                aria-label={c}
                onClick={() => setColor(c)}
                className={cn("flex size-6 items-center justify-center rounded-full ring-offset-2 ring-offset-surface transition cursor-pointer", c === color && "ring-2 ring-fg/60")}
                style={{ background: c }}
              >
                {c === color && <Check className="size-3 text-white" strokeWidth={3} />}
              </button>
            ))}
          </div>
        </div>
      </div>
      {error && (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button type="button" onClick={() => onDone()}>Annuler</Button>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          {project ? "Enregistrer" : "Créer le projet"}
        </Button>
      </div>
    </form>
  );
}

/** Bouton « Nouveau projet » ; s'ouvre aussi avec ?new=1 (palette de commandes). */
export function NewProjectButton() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const fromUrl = params.get("new") === "1";
  const [open, setOpen] = useState(fromUrl);

  useEffect(() => {
    if (fromUrl) {
      const next = new URLSearchParams(params);
      next.delete("new");
      router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
    }
  }, [fromUrl, params, pathname, router]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="primary" onClick={() => setOpen(true)}>
        <Plus /> Nouveau projet
      </Button>
      <DialogContent title="Nouveau projet">
        <ProjectForm
          onDone={(id) => {
            setOpen(false);
            if (id) router.push(`/projects/${id}`);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

export function EditProjectButton({ project }: { project: Editable }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button onClick={() => setOpen(true)}>
        <Pencil /> Modifier
      </Button>
      <DialogContent title="Modifier le projet">
        <ProjectForm project={project} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
