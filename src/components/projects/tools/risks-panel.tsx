"use client";

import { useState } from "react";
import { Grid3x3, Plus, ShieldAlert } from "lucide-react";
import type { Risk } from "@/server/services/project-items";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { RISK_LEVEL, RISK_STATUS } from "@/config/labels";
import { isActiveRisk, riskLevel, type RiskLevel } from "@/lib/pilotage";
import { formatDayShort } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { ToolTitle } from "./tool-title";
import { optionsOf, useItemEditor, type FieldDef } from "./item-editor";

const FIELDS: FieldDef[] = [
  { name: "title", label: "Risque", type: "text", required: true, full: true, placeholder: "ex. Un sponsor se retire" },
  { name: "probability", label: "Probabilité", type: "scale" },
  { name: "impact", label: "Impact", type: "scale" },
  { name: "mitigation", label: "Plan d'action", type: "textarea", placeholder: "Comment l'éviter ou en limiter les effets ?" },
  { name: "owner", label: "Responsable", type: "text" },
  { name: "status", label: "Statut", type: "select", options: optionsOf(RISK_STATUS), defaultValue: "open" },
  { name: "reviewDate", label: "Prochaine revue", type: "date" },
  { name: "description", label: "Causes et conséquences", type: "textarea" },
];

const TINT: Record<RiskLevel, string> = {
  low: "bg-success/10 text-success",
  medium: "bg-info/10 text-info",
  high: "bg-warning/15 text-warning",
  critical: "bg-danger/15 text-danger",
};

export function RisksPanel({ projectId, risks, today }: { projectId: string; risks: Risk[]; today: string }) {
  const editor = useItemEditor({ kind: "risk", projectId, fields: FIELDS, noun: { create: "Nouveau risque", edit: "Modifier le risque" } });
  const [cell, setCell] = useState<{ p: number; i: number } | null>(null);
  const active = risks.filter((r) => isActiveRisk(r.status));
  const at = (p: number, i: number) => active.filter((r) => r.probability === p && r.impact === i);
  // Si le dernier risque de la case filtrée a bougé, le filtre ne s'applique plus
  const filter = cell && at(cell.p, cell.i).length ? cell : null;
  const shown = (filter ? at(filter.p, filter.i) : [...risks]).sort(
    (a, b) => Number(isActiveRisk(b.status)) - Number(isActiveRisk(a.status)) || b.probability * b.impact - a.probability * a.impact,
  );

  return (
    <>
      {editor.dialog}
      {risks.length === 0 ? (
        <EmptyState
          icon={ShieldAlert}
          title="Registre des risques vide"
          description="Note ce qui pourrait faire dérailler le projet, avec sa probabilité, son impact et ton plan d'action."
          action={<Button variant="primary" onClick={editor.create}><Plus /> Ajouter un risque</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
          <Card>
            <CardHeader><ToolTitle icon={Grid3x3} name="Matrice de criticité">Probabilité × impact, de 1 à 25.</ToolTitle></CardHeader>
            <CardContent>
              <div className="flex gap-2">
                <span className="rotate-180 text-center text-[10px] text-fg-subtle [writing-mode:vertical-rl]">Probabilité</span>
                <div className="grid flex-1 grid-cols-[12px_repeat(5,minmax(0,1fr))] gap-1">
                  {[5, 4, 3, 2, 1].flatMap((p) => [
                    <span key={`p${p}`} className="self-center text-[10px] text-fg-subtle">{p}</span>,
                    ...[1, 2, 3, 4, 5].map((i) => {
                      const n = at(p, i).length;
                      const selected = filter?.p === p && filter.i === i;
                      return (
                        <button
                          key={`${p}-${i}`}
                          type="button"
                          disabled={!n}
                          aria-pressed={selected}
                          aria-label={`Probabilité ${p}, impact ${i} : ${n} risque${n > 1 ? "s" : ""}`}
                          onClick={() => setCell(selected ? null : { p, i })}
                          className={cn("flex aspect-square items-center justify-center rounded-md text-sm font-semibold tabular-nums enabled:cursor-pointer enabled:hover:brightness-125", TINT[riskLevel(p * i)], selected && "ring-2 ring-fg/60")}
                        >
                          {n || ""}
                        </button>
                      );
                    }),
                  ])}
                  <span />
                  {[1, 2, 3, 4, 5].map((i) => <span key={i} className="text-center text-[10px] text-fg-subtle">{i}</span>)}
                </div>
              </div>
              <p className="mt-1 text-center text-[10px] text-fg-subtle">Impact</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(Object.keys(RISK_LEVEL) as RiskLevel[]).map((l) => <Badge key={l} tone={RISK_LEVEL[l].tone}>{RISK_LEVEL[l].label}</Badge>)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <div>
                <ToolTitle icon={ShieldAlert} name="Registre des risques">Chaque risque, son responsable et son plan d&apos;action.</ToolTitle>
                {filter && (
                  <button type="button" onClick={() => setCell(null)} className="mt-1 text-xs text-accent hover:underline cursor-pointer">Voir tous les risques</button>
                )}
              </div>
              <Button size="sm" variant="primary" onClick={editor.create}><Plus /> Ajouter un risque</Button>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col">
                {shown.map((r) => {
                  const score = r.probability * r.impact;
                  const level = RISK_LEVEL[riskLevel(score)];
                  const live = isActiveRisk(r.status);
                  return (
                    <li key={r.id} className="border-b border-border last:border-0">
                      <button type="button" onClick={() => editor.edit(r)} className={cn("flex w-full items-start gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-surface-hover cursor-pointer", !live && "opacity-55")}>
                        <Badge tone={live ? level.tone : "neutral"} className="mt-px w-20 shrink-0 justify-center tabular-nums">{score} · {level.label}</Badge>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13px] text-fg">{r.title}</span>
                          {r.mitigation && <span className="mt-0.5 line-clamp-2 block text-xs text-fg-muted">{r.mitigation}</span>}
                          <span className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-fg-subtle">
                            <span>{RISK_STATUS[r.status]}</span>
                            {r.owner && <span>{r.owner}</span>}
                            {r.reviewDate && <span className={cn(live && r.reviewDate < today && "text-danger")}>Revue le {formatDayShort(r.reviewDate)}</span>}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}
