"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { PROJECT_STATUS } from "@/config/labels";
import { deleteProjectAction, restoreProjectAction, updateProjectAction } from "@/app/actions/projects";

export function ProjectStatusSelect({ id, status }: { id: string; status: keyof typeof PROJECT_STATUS }) {
  const [pending, start] = useTransition();
  return (
    <select
      aria-label="Statut du projet"
      value={status}
      disabled={pending}
      onChange={(e) =>
        start(async () => {
          const r = await updateProjectAction(id, { status: e.target.value as keyof typeof PROJECT_STATUS });
          if (!r.ok) toast.error(r.error);
        })
      }
      className="h-8 cursor-pointer rounded-lg border border-border bg-bg-subtle px-2.5 text-xs text-fg hover:border-border-strong focus:outline-none"
    >
      {Object.entries(PROJECT_STATUS).map(([k, v]) => (
        <option key={k} value={k}>{v}</option>
      ))}
    </select>
  );
}

export function DeleteProjectButton({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="ghost" size="icon" aria-label="Supprimer le projet" onClick={() => setOpen(true)} className="hover:text-danger">
        <Trash2 />
      </Button>
      <DialogContent title="Supprimer ce projet ?" description="Ses tâches et notes sont conservées et restent accessibles sans projet. Tu pourras annuler juste après.">
        <div className="flex justify-end gap-2">
          <Button onClick={() => setOpen(false)}>Annuler</Button>
          <Button
            variant="danger"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await deleteProjectAction(id);
                if (!r.ok) return void toast.error(r.error);
                // Les pages visitées restent en mémoire : on referme la boîte avant de partir
                setOpen(false);
                toast("Projet supprimé", {
                  description: name,
                  duration: 10000,
                  action: { label: "Annuler", onClick: () => void restoreProjectAction(id).then(() => router.push(`/projects/${id}`)) },
                });
                router.push("/projects");
              })
            }
          >
            <Trash2 /> Supprimer
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
