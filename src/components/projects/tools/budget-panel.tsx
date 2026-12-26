"use client";

import { useState, useTransition } from "react";
import { ChartBar, Loader2, Pencil, Plus, Wallet } from "lucide-react";
import type { BudgetItem } from "@/server/services/project-items";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { BUDGET_KIND } from "@/config/labels";
import { budgetTotals, formatMoney, lineForecast, parseMoney } from "@/lib/pilotage";
import { formatDayShort } from "@/lib/dates";
import { saveCharterAction } from "@/app/actions/pilotage";
import { optionsOf, useItemEditor, type FieldDef } from "./item-editor";
import { Stat } from "./stat";
import { ToolTitle } from "./tool-title";

const FIELDS: FieldDef[] = [
  { name: "label", label: "Libellé", type: "text", required: true, full: true, placeholder: "ex. Location de la salle" },
  { name: "kind", label: "Type", type: "select", options: optionsOf(BUDGET_KIND), defaultValue: "expense" },
  { name: "category", label: "Catégorie", type: "text", placeholder: "ex. Logistique" },
  { name: "plannedCents", label: "Montant prévu (€)", type: "money", placeholder: "0" },
  { name: "actualCents", label: "Montant réel (€)", type: "money", placeholder: "0", hint: "Déjà payé ou reçu" },
  { name: "date", label: "Date", type: "date" },
  { name: "settled", label: "Ligne soldée : le montant réel est définitif", type: "checkbox" },
];

export function BudgetPanel({ projectId, items, budgetCents }: { projectId: string; items: BudgetItem[]; budgetCents: number | null }) {
  const editor = useItemEditor({ kind: "budget", projectId, fields: FIELDS, noun: { create: "Nouvelle ligne de budget", edit: "Modifier la ligne" } });
  const { expense, income } = budgetTotals(items);
  const left = budgetCents === null ? null : budgetCents - expense.forecast;
  const balance = income.forecast - expense.forecast;

  const categories = new Map<string, { planned: number; actual: number }>();
  for (const l of items) {
    if (l.kind !== "expense") continue;
    const c = categories.get(l.category || "Sans catégorie") ?? { planned: 0, actual: 0 };
    categories.set(l.category || "Sans catégorie", { planned: c.planned + l.plannedCents, actual: c.actual + l.actualCents });
  }
  const sorted = [...items].sort((a, b) => a.kind.localeCompare(b.kind) || (a.date ?? "9999").localeCompare(b.date ?? "9999"));

  return (
    <div className="flex flex-col gap-4">
      {editor.dialog}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <EnvelopeCard projectId={projectId} budgetCents={budgetCents} />
        <Stat label="Dépensé" value={formatMoney(expense.actual)} hint={budgetCents ? `${Math.round((expense.actual / budgetCents) * 100)} % de l'enveloppe` : `sur ${formatMoney(expense.planned)} prévus`} />
        <Stat
          label="Dépense finale estimée"
          value={formatMoney(expense.forecast)}
          tone={left !== null && left < 0 ? "danger" : undefined}
          hint={left === null ? "Fixe une enveloppe pour comparer" : left < 0 ? `Dépassement de ${formatMoney(-left)}` : `Il restera ${formatMoney(left)}`}
        />
        <Stat label="Solde recettes et dépenses" value={formatMoney(balance)} tone={balance < 0 ? "warning" : balance > 0 ? "success" : undefined} hint={`${formatMoney(income.actual)} reçus sur ${formatMoney(income.forecast)}`} />
      </div>
      {items.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="Budget prévisionnel vide"
          description="Ajoute tes dépenses et tes recettes prévues, comme les sponsors ou les inscriptions, puis complète avec les montants réels."
          action={<Button variant="primary" onClick={editor.create}><Plus /> Ajouter une ligne</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
          <Card>
            <CardHeader>
              <ToolTitle icon={Wallet} name="Budget prévisionnel et réel">Compare ce qui était prévu, ce qui est payé et le coût final estimé.</ToolTitle>
              <Button size="sm" variant="primary" onClick={editor.create}><Plus /> Ajouter une ligne</Button>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-[13px]">
                <thead className="border-b border-border text-left text-[11px] text-fg-subtle">
                  <tr>
                    <th className="px-2 py-2 font-medium">Libellé</th>
                    <th className="px-2 py-2 font-medium">Date</th>
                    <th className="px-2 py-2 text-right font-medium">Prévu</th>
                    <th className="px-2 py-2 text-right font-medium">Réel</th>
                    <th className="px-2 py-2 text-right font-medium">Estimation finale</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((l) => (
                    <tr key={l.id} className="border-b border-border last:border-0 hover:bg-surface-hover">
                      <td className="px-2 py-2">
                        <button type="button" onClick={() => editor.edit(l)} className="text-left text-fg hover:text-accent cursor-pointer">{l.label}</button>
                        <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-fg-subtle">
                          <Badge tone={l.kind === "income" ? "success" : "neutral"}>{BUDGET_KIND[l.kind]}</Badge>
                          {l.category}
                          {l.settled && <span>· Soldée</span>}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-fg-muted">{l.date ? formatDayShort(l.date) : "—"}</td>
                      <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums text-fg-muted">{formatMoney(l.plannedCents)}</td>
                      <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">{formatMoney(l.actualCents)}</td>
                      <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">{formatMoney(lineForecast(l))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><ToolTitle icon={ChartBar} name="Répartition des coûts">Payé sur prévu, par catégorie.</ToolTitle></CardHeader>
            <CardContent className="flex flex-col gap-3">
              {categories.size === 0 && <p className="text-[13px] text-fg-subtle">Aucune dépense pour l&apos;instant.</p>}
              {[...categories].sort((a, b) => b[1].planned - a[1].planned).map(([name, c]) => (
                <div key={name}>
                  <div className="mb-1 flex justify-between gap-2 text-xs">
                    <span className="truncate text-fg-muted">{name}</span>
                    <span className="shrink-0 tabular-nums text-fg-subtle">{formatMoney(c.actual)} / {formatMoney(c.planned)}</span>
                  </div>
                  <Progress value={c.planned ? Math.round((c.actual / c.planned) * 100) : c.actual ? 100 : 0} tone={c.actual > c.planned ? "danger" : "accent"} />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

function EnvelopeCard({ projectId, budgetCents }: { projectId: string; budgetCents: number | null }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cents = parseMoney(String(new FormData(e.currentTarget).get("budget") ?? ""));
    if (Number.isNaN(cents)) return setError("Écris un montant comme 1250 ou 99,90");
    start(async () => {
      const r = await saveCharterAction(projectId, { budgetCents: cents });
      if (!r.ok) return setError(r.error);
      setError(undefined);
      setOpen(false);
    });
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <button type="button" onClick={() => setOpen(true)} aria-label="Modifier l'enveloppe" className="group text-left cursor-pointer">
        <Card className="h-full px-4 py-3 transition-colors group-hover:border-border-strong">
          <p className="flex items-center justify-between text-[11px] text-fg-subtle">Enveloppe <Pencil className="size-3" /></p>
          <p className="mt-1 truncate text-lg font-semibold tabular-nums">{budgetCents === null ? "À définir" : formatMoney(budgetCents)}</p>
          <p className="mt-0.5 text-[11px] text-fg-subtle">Montant maximum à dépenser</p>
        </Card>
      </button>
      <DialogContent title="Enveloppe du projet">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field label="Montant maximum (€)" error={error} hint="Laisse vide pour ne pas fixer d'enveloppe">
            <Input name="budget" inputMode="decimal" autoFocus defaultValue={budgetCents === null ? "" : String(budgetCents / 100).replace(".", ",")} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" onClick={() => setOpen(false)}>Annuler</Button>
            <Button type="submit" variant="primary" disabled={pending}>{pending && <Loader2 className="animate-spin" />} Enregistrer</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
