"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2, StickyNote, X } from "lucide-react";
import type { Note } from "@/server/services/notes";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { createQuickNoteAction, deleteNoteAction, restoreNoteAction } from "@/app/(app)/dashboard/actions";

export function QuickNotesCard({ notes }: { notes: Note[] }) {
  const [value, setValue] = useState("");
  const [pending, start] = useTransition();

  const save = () => {
    if (!value.trim()) return;
    start(async () => {
      const r = await createQuickNoteAction(value);
      if (!r.ok) return void toast.error(r.error);
      setValue("");
    });
  };

  const remove = (n: Note) => {
    toast("Note supprimée", { duration: 8000, action: { label: "Annuler", onClick: () => void restoreNoteAction(n.id) } });
    start(async () => {
      const r = await deleteNoteAction(n.id);
      if (!r.ok) toast.error(r.error);
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <StickyNote className="size-3.5" /> Notes rapides
        </CardTitle>
        {pending && <Loader2 className="size-3.5 animate-spin text-fg-subtle" />}
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <div className="relative">
          <Textarea
            rows={2}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                save();
              }
            }}
            placeholder="Une idée, un rappel, un numéro…"
            aria-label="Nouvelle note rapide"
            maxLength={5000}
          />
          <div className="mt-1.5 flex items-center justify-between">
            <span className="flex items-center gap-1 text-[10px] text-fg-subtle">
              <Kbd>Ctrl</Kbd>+<Kbd>Entrée</Kbd>
            </span>
            <button
              onClick={save}
              disabled={!value.trim() || pending}
              className="h-6 rounded-md bg-surface-active px-2.5 text-[11px] font-medium text-fg transition-colors hover:bg-accent disabled:opacity-40 cursor-pointer"
            >
              Enregistrer
            </button>
          </div>
        </div>
        <ul className="flex max-h-64 flex-col gap-1.5 overflow-y-auto">
          {notes.map((n) => (
            <li key={n.id} className="group relative rounded-lg border border-border bg-bg-subtle/60 px-3 py-2 pr-8">
              <p className="whitespace-pre-wrap break-words text-[13px] leading-5 text-fg-muted">{n.content}</p>
              <button
                onClick={() => remove(n)}
                aria-label="Supprimer la note"
                className="absolute right-1.5 top-1.5 rounded-md p-1 text-fg-subtle opacity-100 transition-opacity hover:bg-surface-active hover:text-danger sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
