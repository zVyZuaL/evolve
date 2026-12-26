"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { AlertTriangle, Grid2x2, Plus, Table2, Users } from "lucide-react";
import type { Stakeholder } from "@/server/services/project-items";
import type { RaciCell, RaciRole } from "@/server/services/project-planning";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { RACI_ROLE } from "@/config/labels";
import { stakeholderStrategy } from "@/lib/pilotage";
import { cn } from "@/lib/utils";
import { ToolTitle } from "./tool-title";
import { setRaciAction } from "@/app/actions/pilotage";
import { useItemEditor, type FieldDef } from "./item-editor";

const FIELDS: FieldDef[] = [
  { name: "name", label: "Nom", type: "text", required: true, full: true, placeholder: "Une personne ou une organisation" },
  { name: "role", label: "Rôle dans le projet", type: "text", placeholder: "ex. Sponsor, bénévole" },
  { name: "organization", label: "Organisation", type: "text" },
  { name: "contact", label: "Contact", type: "text", full: true, placeholder: "Email ou téléphone" },
  { name: "influence", label: "Influence", type: "scale", hint: "Son pouvoir sur le projet" },
  { name: "interest", label: "Intérêt", type: "scale", hint: "À quel point le projet compte pour elle" },
  { name: "notes", label: "Attentes et notes", type: "textarea" },
];

const QUADRANTS = ["Garder satisfait", "Gérer de près", "Surveiller", "Tenir informé"];

const CELL_TONE: Record<RaciRole, string> = {
  R: "border-accent/40 bg-accent-soft text-accent",
  A: "border-warning/40 bg-warning/10 text-warning",
  C: "border-info/40 bg-info/10 text-info",
  I: "border-border-strong bg-surface-active text-fg-muted",
};

export function TeamPanel({ projectId, people, tasks, raci }: { projectId: string; people: Stakeholder[]; tasks: { id: string; title: string }[]; raci: RaciCell[] }) {
  const editor = useItemEditor({ kind: "stakeholder", projectId, fields: FIELDS, noun: { create: "Nouvelle partie prenante", edit: "Modifier la partie prenante" } });
  if (!people.length)
    return (
      <>
        {editor.dialog}
        <EmptyState
          icon={Users}
          title="Registre des parties prenantes vide"
          description="Ajoute les personnes concernées par le projet, toi compris, pour répartir les rôles et savoir qui impliquer."
          action={<Button variant="primary" onClick={editor.create}><Plus /> Ajouter une personne</Button>}
        />
      </>
    );
  return (
    <div className="flex flex-col gap-4">
      {editor.dialog}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <ToolTitle icon={Users} name="Registre des parties prenantes">Toutes les personnes et organisations concernées.</ToolTitle>
            <Button size="sm" variant="primary" onClick={editor.create}><Plus /> Ajouter une personne</Button>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col">
              {people.map((p) => (
                <li key={p.id} className="border-b border-border last:border-0">
                  <button type="button" onClick={() => editor.edit(p)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-surface-hover cursor-pointer">
                    <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-active text-[11px] font-medium text-fg-muted">{p.name.slice(0, 1).toUpperCase()}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] text-fg">{p.name}</span>
                      <span className="block truncate text-[11px] text-fg-subtle">{[p.role, p.organization, p.contact].filter(Boolean).join(" · ") || "Rôle à préciser"}</span>
                    </span>
                    <Badge>{stakeholderStrategy(p.influence, p.interest)}</Badge>
                  </button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><ToolTitle icon={Grid2x2} name="Matrice influence / intérêt">Aussi appelée matrice de Mendelow : qui impliquer, et à quel point.</ToolTitle></CardHeader>
          <CardContent>
            <div className="flex gap-2">
              <span className="rotate-180 text-center text-[10px] text-fg-subtle [writing-mode:vertical-rl]">Influence</span>
              <div className="grid flex-1 grid-cols-2 gap-1.5">
                {QUADRANTS.map((q) => (
                  <div key={q} className={cn("min-h-24 rounded-lg border border-border p-2.5", q === "Gérer de près" ? "bg-accent-soft" : "bg-bg-subtle/60")}>
                    <p className="text-[11px] font-medium text-fg-muted">{q}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {people.filter((p) => stakeholderStrategy(p.influence, p.interest) === q).map((p) => <Badge key={p.id}>{p.name}</Badge>)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <p className="mt-1 text-center text-[10px] text-fg-subtle">Intérêt</p>
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader className="flex-col items-start sm:flex-row sm:items-center">
          <ToolTitle icon={Table2} name="Matrice RACI">Qui réalise, approuve, est consulté ou informé pour chaque tâche.</ToolTitle>
          <span className="flex flex-wrap gap-1.5 sm:justify-end">
            {(Object.keys(RACI_ROLE) as RaciRole[]).map((r) => <Badge key={r} tone={RACI_ROLE[r].tone}>{r} · {RACI_ROLE[r].label}</Badge>)}
          </span>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {tasks.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-fg-subtle">Ajoute des tâches au projet pour répartir les rôles.</p>
          ) : (
            <table className="text-[13px]" style={{ minWidth: 260 + people.length * 90 }}>
              <thead className="text-[11px] text-fg-subtle">
                <tr>
                  <th className="px-2 py-2 text-left font-medium">Tâche</th>
                  {people.map((p) => <th key={p.id} className="max-w-28 truncate px-2 py-2 text-center font-medium">{p.name}</th>)}
                </tr>
              </thead>
              <tbody>
                {tasks.map((t) => {
                  const roles = raci.filter((c) => c.taskId === t.id);
                  const approvers = roles.filter((c) => c.role === "A").length;
                  const warning = !roles.length ? null : approvers > 1 ? "Une seule personne doit approuver" : !roles.some((c) => c.role === "R") ? "Personne ne réalise cette tâche" : null;
                  return (
                    <tr key={t.id} className="border-t border-border">
                      <td className="w-72 px-2 py-1.5">
                        <span className="block truncate text-fg">{t.title}</span>
                        {warning && <span className="flex items-center gap-1 text-[11px] text-warning"><AlertTriangle className="size-3" /> {warning}</span>}
                      </td>
                      {people.map((p) => (
                        <td key={p.id} className="px-2 py-1.5 text-center">
                          <RaciSelect taskId={t.id} stakeholderId={p.id} label={`Rôle de ${p.name} pour « ${t.title} »`} role={roles.find((c) => c.stakeholderId === p.id)?.role ?? null} />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function RaciSelect({ taskId, stakeholderId, role, label }: { taskId: string; stakeholderId: string; role: RaciRole | null; label: string }) {
  const [pending, start] = useTransition();
  return (
    <select
      aria-label={label}
      value={role ?? ""}
      disabled={pending}
      onChange={(e) => {
        const next = (e.target.value || null) as RaciRole | null;
        start(async () => {
          const r = await setRaciAction(taskId, stakeholderId, next);
          if (!r.ok) toast.error(r.error);
        });
      }}
      className={cn("h-7 w-12 cursor-pointer appearance-none rounded-md border text-center text-xs font-semibold [text-align-last:center] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50", role ? CELL_TONE[role] : "border-border bg-bg-subtle text-fg-subtle")}
    >
      <option value="">–</option>
      {(Object.keys(RACI_ROLE) as RaciRole[]).map((r) => <option key={r} value={r}>{r}</option>)}
    </select>
  );
}
