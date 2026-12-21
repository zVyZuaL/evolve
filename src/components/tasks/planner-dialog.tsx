"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { AlertTriangle, Loader2, Sparkles, X } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PRIORITY } from "@/config/labels";
import { formatDayShort, formatMinutes, formatWeekdayShort } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { applyPlanAction, buildPlanAction } from "@/app/actions/tasks";
import type { Plan } from "@/server/services/planner";

/**
 * Planification intelligente : propose une répartition, l'utilisateur retire ce qu'il veut,
 * puis valide. Rien n'est modifié avant la validation.
 */
export function PlannerButton() {
  const [open, setOpen] = useState(false);
  const [plan, setPlan] = useState<(Plan & { capacity: number }) | null>(null);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [loading, startLoading] = useTransition();
  const [applying, startApply] = useTransition();

  const load = () => {
    setOpen(true);
    setPlan(null);
    setExcluded(new Set());
    startLoading(async () => {
      const r = await buildPlanAction(7);
      if (!r.ok) {
        toast.error(r.error);
        setOpen(false);
      } else setPlan(r.data!);
    });
  };

  const assignments = plan?.days.flatMap((d) => d.tasks.filter((t) => !excluded.has(t.id)).map((t) => ({ taskId: t.id, date: d.date }))) ?? [];

  const apply = () =>
    startApply(async () => {
      const r = await applyPlanAction(assignments);
      if (!r.ok) return void toast.error(r.error);
      toast.success(`${r.data} tâche${(r.data ?? 0) > 1 ? "s" : ""} planifiée${(r.data ?? 0) > 1 ? "s" : ""}`);
      setOpen(false);
    });

  const total = plan?.days.reduce((s, d) => s + d.tasks.length, 0) ?? 0;

  return (
    <>
      <Button onClick={load}>
        <Sparkles className="text-accent" /> Planifier ma semaine
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          wide
          title="Proposition de planning"
          description="Les tâches non planifiées sont réparties selon leur priorité, leur échéance, leur durée et ton temps disponible. Rien n'est modifié avant ta validation."
        >
          {loading || !plan ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-fg-subtle">
              <Loader2 className="size-4 animate-spin" /> Calcul du planning…
            </div>
          ) : total === 0 && plan.unplanned.length === 0 ? (
            <p className="py-10 text-center text-sm text-fg-subtle">Toutes tes tâches ouvertes sont déjà planifiées.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {plan.days
                .filter((d) => d.tasks.length || d.busy || d.fixed)
                .map((d) => {
                  const used = d.busy + d.fixed + d.tasks.filter((t) => !excluded.has(t.id)).reduce((s, t) => s + t.minutes, 0);
                  const over = used > d.capacity;
                  return (
                    <div key={d.date} className="rounded-lg border border-border bg-bg-subtle/60 p-3">
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <p className="text-xs font-medium">
                          <span className="capitalize">{formatWeekdayShort(d.date)}</span> <span className="text-fg-subtle">{formatDayShort(d.date)}</span>
                        </p>
                        <p className={cn("text-[11px] tabular-nums", over ? "text-danger" : "text-fg-subtle")}>
                          {formatMinutes(used)} / {formatMinutes(d.capacity)}
                          {d.busy > 0 && ` · dont ${formatMinutes(d.busy)} de rendez-vous`}
                        </p>
                      </div>
                      <ul className="flex flex-col gap-1">
                        {d.tasks.map((t) => {
                          const off = excluded.has(t.id);
                          return (
                            <li key={t.id} className={cn("flex items-center gap-2 rounded-md px-2 py-1 text-[13px]", off && "opacity-40 line-through")}>
                              {plan.atRisk.includes(t.id) && <AlertTriangle className="size-3.5 shrink-0 text-danger" aria-label="Échéance à risque" />}
                              <span className="min-w-0 flex-1 truncate">{t.title}</span>
                              {t.projectName && <span className="hidden text-[11px] text-fg-subtle sm:inline">{t.projectName}</span>}
                              <Badge tone={PRIORITY[t.priority].tone}>{PRIORITY[t.priority].label}</Badge>
                              <span className="w-12 text-right text-[11px] tabular-nums text-fg-subtle">{formatMinutes(t.minutes)}</span>
                              <button
                                onClick={() => setExcluded((s) => { const n = new Set(s); if (n.has(t.id)) n.delete(t.id); else n.add(t.id); return n; })}
                                aria-label={off ? `Réintégrer « ${t.title} »` : `Retirer « ${t.title} » du planning`}
                                className="rounded p-0.5 text-fg-subtle hover:bg-surface-active hover:text-fg cursor-pointer"
                              >
                                <X className={cn("size-3.5", off && "rotate-45")} />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
              {plan.atRisk.length > 0 && (
                <p className="flex items-center gap-2 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
                  <AlertTriangle className="size-3.5" /> {plan.atRisk.length} tâche{plan.atRisk.length > 1 ? "s" : ""} ne tien{plan.atRisk.length > 1 ? "nent" : "t"} pas avant {plan.atRisk.length > 1 ? "leur" : "son"} échéance : allège ces journées ou décale l&apos;échéance.
                </p>
              )}
              {plan.unplanned.length > 0 && (
                <p className="text-xs text-fg-subtle">
                  Pas de place cette semaine pour : {plan.unplanned.map((t) => t.title).join(", ")}.
                </p>
              )}
              <div className="flex justify-end gap-2 border-t border-border pt-3">
                <Button onClick={() => setOpen(false)}>Annuler</Button>
                <Button variant="primary" onClick={apply} disabled={applying || assignments.length === 0}>
                  {applying && <Loader2 className="animate-spin" />}
                  Appliquer ({assignments.length})
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
