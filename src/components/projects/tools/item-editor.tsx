"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2, Trash2 } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Select } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { parseMoney } from "@/lib/pilotage";
import { formatMinutes, parseDuration } from "@/lib/dates";
import type { ProjectItemKind } from "@/server/validation";
import { deleteItemAction, restoreItemAction, saveItemAction } from "@/app/actions/pilotage";

export type FieldDef = {
  name: string;
  label: string;
  type: "text" | "textarea" | "date" | "select" | "scale" | "money" | "duration" | "checkbox";
  options?: { value: string; label: string }[];
  required?: boolean;
  hint?: string;
  placeholder?: string;
  /** Occupe toute la largeur du formulaire */
  full?: boolean;
  defaultValue?: string | number | boolean;
};
type Item = { id: string } & Record<string, unknown>;

export const optionsOf = (labels: Record<string, string | { label: string }>) =>
  Object.entries(labels).map(([value, l]) => ({ value, label: typeof l === "string" ? l : l.label }));

const SCALE = ["1 · Très faible", "2 · Faible", "3 · Moyen", "4 · Fort", "5 · Très fort"];

function initialText(f: FieldDef, v: unknown): string {
  if (v === null || v === undefined) return "";
  if (f.type === "money") return v === 0 ? "" : String(Number(v) / 100).replace(".", ",");
  if (f.type === "duration") return formatMinutes(Number(v));
  return String(v);
}

/** Lit le formulaire. Lève une erreur lisible si un montant ou une durée est illisible. */
function readForm(form: FormData, fields: FieldDef[]) {
  const values: Record<string, unknown> = {};
  for (const f of fields) {
    const raw = String(form.get(f.name) ?? "").trim();
    if (f.type === "checkbox") values[f.name] = form.get(f.name) === "on";
    else if (f.type === "scale") values[f.name] = Number(raw);
    else if (f.type === "money") {
      const c = parseMoney(raw);
      if (Number.isNaN(c)) throw new Error(`${f.label} : écris un montant comme 1250 ou 99,90`);
      values[f.name] = c ?? 0;
    } else if (f.type === "duration") {
      const m = parseDuration(raw);
      if (Number.isNaN(m)) throw new Error(`${f.label} : écris une durée comme 1h30 ou 45 min`);
      values[f.name] = m;
    } else values[f.name] = raw || null;
  }
  return values;
}

/**
 * Éditeur commun aux registres d'un projet : ouvre une fenêtre de création ou de modification
 * à partir d'une simple description des champs.
 */
export function useItemEditor({ kind, projectId, fields, noun }: { kind: ProjectItemKind; projectId: string; fields: FieldDef[]; noun: { create: string; edit: string } }) {
  const [state, setState] = useState<{ item?: Item } | null>(null);
  const close = () => setState(null);
  return {
    create: () => setState({}),
    edit: (item: Item) => setState({ item }),
    dialog: (
      <Dialog open={state !== null} onOpenChange={(o) => !o && close()}>
        {state && (
          <DialogContent title={state.item ? noun.edit : noun.create}>
            <ItemForm kind={kind} projectId={projectId} fields={fields} item={state.item} onDone={close} />
          </DialogContent>
        )}
      </Dialog>
    ),
  };
}

function ItemForm({ kind, projectId, fields, item, onDone }: { kind: ProjectItemKind; projectId: string; fields: FieldDef[]; item?: Item; onDone: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    let values: Record<string, unknown>;
    try {
      values = readForm(new FormData(e.currentTarget), fields);
    } catch (err) {
      return setError((err as Error).message);
    }
    start(async () => {
      const r = await saveItemAction(kind, projectId, item?.id ?? null, values);
      if (!r.ok) return setError(r.error);
      onDone();
    });
  };

  const remove = () => {
    if (!item) return;
    onDone();
    toast("Élément supprimé", { duration: 8000, action: { label: "Annuler", onClick: () => void restoreItemAction(kind, item.id) } });
    void deleteItemAction(kind, item.id).then((r) => {
      if (!r.ok) toast.error(r.error);
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        {fields.map((f, i) => {
          const value = item ? item[f.name] : f.defaultValue;
          const common = { name: f.name, required: f.required, placeholder: f.placeholder, autoFocus: i === 0 };
          if (f.type === "checkbox")
            return (
              <label key={f.name} className="col-span-2 flex cursor-pointer items-center gap-2 text-[13px] text-fg-muted">
                <input type="checkbox" name={f.name} defaultChecked={Boolean(value)} className="size-4 accent-[var(--accent)]" />
                {f.label}
              </label>
            );
          return (
            <Field key={f.name} label={f.label} hint={f.hint} className={f.full || f.type === "textarea" ? "col-span-2" : undefined}>
              {f.type === "textarea" ? (
                <Textarea {...common} rows={3} maxLength={10000} defaultValue={initialText(f, value)} />
              ) : f.type === "select" || f.type === "scale" ? (
                <Select name={f.name} defaultValue={initialText(f, value ?? (f.type === "scale" ? 3 : ""))}>
                  {f.type === "scale"
                    ? SCALE.map((l, n) => <option key={l} value={n + 1}>{l}</option>)
                    : f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </Select>
              ) : (
                <Input {...common} type={f.type === "date" ? "date" : "text"} inputMode={f.type === "money" ? "decimal" : undefined} maxLength={300} defaultValue={initialText(f, value)} />
              )}
            </Field>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
          {error}
        </p>
      )}
      <div className="flex items-center justify-between gap-2 border-t border-border pt-4">
        {item ? (
          <Button type="button" variant="ghost" size="sm" onClick={remove} className="text-danger hover:text-danger">
            <Trash2 /> Supprimer
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" onClick={onDone}>Annuler</Button>
          <Button type="submit" variant="primary" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            {item ? "Enregistrer" : "Ajouter"}
          </Button>
        </div>
      </div>
    </form>
  );
}
