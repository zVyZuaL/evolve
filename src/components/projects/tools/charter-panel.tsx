"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Compass, Grid2x2, Loader2 } from "lucide-react";
import type { Charter } from "@/server/services/pilotage";
import type { CharterInput } from "@/server/validation";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ToolTitle } from "./tool-title";
import { saveCharterAction } from "@/app/actions/pilotage";

type TextKey = Exclude<keyof CharterInput, "budgetCents">;

const CHARTER: { name: TextKey; label: string; placeholder: string }[] = [
  { name: "context", label: "Contexte et enjeux", placeholder: "Pourquoi ce projet, pourquoi maintenant ?" },
  { name: "deliverables", label: "Livrables attendus", placeholder: "Ce qui sera concrètement produit ou livré" },
  { name: "scopeIn", label: "Dans le périmètre", placeholder: "Ce que le projet couvre" },
  { name: "scopeOut", label: "Hors périmètre", placeholder: "Ce que le projet ne couvre pas" },
  { name: "successCriteria", label: "Critères de réussite", placeholder: "Résultats mesurables, avec un chiffre et une date" },
  { name: "constraints", label: "Contraintes et hypothèses", placeholder: "Budget, délais, règles, dépendances externes" },
];

const SWOT: { name: TextKey; label: string; placeholder: string; bar: string }[] = [
  { name: "strengths", label: "Forces", placeholder: "Atouts internes", bar: "bg-success" },
  { name: "weaknesses", label: "Faiblesses", placeholder: "Limites internes", bar: "bg-warning" },
  { name: "opportunities", label: "Opportunités", placeholder: "Facteurs externes favorables", bar: "bg-info" },
  { name: "threats", label: "Menaces", placeholder: "Facteurs externes défavorables", bar: "bg-danger" },
];

export function CharterPanel({ projectId, charter }: { projectId: string; charter: Charter | null }) {
  const [dirty, setDirty] = useState(false);
  const [pending, start] = useTransition();

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const values = Object.fromEntries([...CHARTER, ...SWOT].map(({ name }) => [name, String(f.get(name) ?? "").trim() || null])) as CharterInput;
    start(async () => {
      const r = await saveCharterAction(projectId, values);
      if (!r.ok) return void toast.error(r.error);
      setDirty(false);
      toast.success("Cadrage enregistré");
    });
  };

  return (
    <form onSubmit={submit} onChange={() => setDirty(true)} className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <ToolTitle icon={Compass} name="Charte de projet">Fixe le cadre : pourquoi le projet existe, ce qu&apos;il livre et ce qu&apos;il ne couvre pas.</ToolTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          {CHARTER.map((c) => (
            <Field key={c.name} label={c.label}>
              <Textarea name={c.name} rows={4} maxLength={10000} placeholder={c.placeholder} defaultValue={charter?.[c.name] ?? ""} />
            </Field>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <ToolTitle icon={Grid2x2} name="Analyse SWOT">Forces et faiblesses internes, opportunités et menaces externes.</ToolTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          {SWOT.map((c) => (
            <div key={c.name} className="flex gap-3">
              <span aria-hidden className={cn("w-0.5 shrink-0 rounded-full", c.bar)} />
              <Field label={c.label} className="flex-1">
                <Textarea name={c.name} rows={4} maxLength={10000} placeholder={c.placeholder} defaultValue={charter?.[c.name] ?? ""} />
              </Field>
            </div>
          ))}
        </CardContent>
      </Card>
      <div className="sticky bottom-20 z-10 flex items-center justify-end gap-3 md:bottom-4">
        {dirty && <span className="rounded-md bg-bg px-2 py-1 text-xs text-warning">Modifications non enregistrées</span>}
        <Button type="submit" variant="primary" disabled={pending || !dirty}>
          {pending && <Loader2 className="animate-spin" />} Enregistrer le cadrage
        </Button>
      </div>
    </form>
  );
}
