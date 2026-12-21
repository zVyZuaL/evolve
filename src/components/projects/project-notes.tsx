"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ExternalLink, FileText, Link2, Loader2, X } from "lucide-react";
import type { Note } from "@/server/services/notes";
import { Input, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { createProjectNoteAction } from "@/app/actions/projects";
import { deleteNoteAction, restoreNoteAction } from "@/app/actions/notes";

/** Notes et documents (liens) rattachés au projet. */
export function ProjectNotes({ projectId, notes }: { projectId: string; notes: Note[] }) {
  const [mode, setMode] = useState<"note" | "link">("note");
  const [pending, start] = useTransition();
  const [formKey, setFormKey] = useState(0);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const title = String(f.get("title") ?? "").trim() || null;
    const content = String(f.get("content") ?? "").trim();
    const url = String(f.get("url") ?? "").trim() || null;
    start(async () => {
      const r = await createProjectNoteAction(projectId, mode === "link" ? { title, content: content || url || "", url, kind: "resource" } : { title, content, kind: "note" });
      if (!r.ok) return void toast.error(r.error);
      setFormKey((k) => k + 1);
    });
  };

  const remove = (n: Note) => {
    toast("Élément supprimé", { duration: 8000, action: { label: "Annuler", onClick: () => void restoreNoteAction(n.id) } });
    start(async () => {
      const r = await deleteNoteAction(n.id);
      if (!r.ok) toast.error(r.error);
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <form key={formKey} onSubmit={submit} className="flex flex-col gap-2 rounded-lg border border-border bg-bg-subtle/60 p-2.5">
        <div className="flex gap-1">
          {(["note", "link"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              aria-pressed={mode === m}
              className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-xs cursor-pointer ${mode === m ? "bg-surface-active text-fg" : "text-fg-subtle hover:text-fg-muted"}`}
            >
              {m === "note" ? <FileText className="size-3.5" /> : <Link2 className="size-3.5" />}
              {m === "note" ? "Note" : "Document / lien"}
            </button>
          ))}
        </div>
        <Input name="title" placeholder={mode === "note" ? "Titre (facultatif)" : "Nom du document"} maxLength={300} aria-label="Titre" />
        {mode === "link" && <Input name="url" type="url" required placeholder="https://drive.google.com/…" aria-label="Adresse du document" />}
        <Textarea name="content" rows={mode === "note" ? 3 : 2} required={mode === "note"} placeholder={mode === "note" ? "Compte rendu, idée, décision…" : "Description (facultatif)"} aria-label="Contenu" />
        <div className="flex justify-end">
          <Button type="submit" size="sm" variant="primary" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            {mode === "note" ? "Ajouter la note" : "Ajouter le document"}
          </Button>
        </div>
      </form>
      {notes.length === 0 && <p className="py-3 text-center text-[13px] text-fg-subtle">Aucune note ni document pour l&apos;instant.</p>}
      <ul className="flex flex-col gap-2">
        {notes.map((n) => (
          <li key={n.id} className="group relative rounded-lg border border-border bg-bg-subtle/60 px-3 py-2.5 pr-9">
            {n.url ? (
              <a href={n.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-[13px] font-medium text-fg hover:text-accent">
                <Link2 className="size-3.5 shrink-0 text-fg-subtle" />
                <span className="truncate">{n.title || n.url}</span>
                <ExternalLink className="size-3 shrink-0 text-fg-subtle" />
              </a>
            ) : (
              n.title && <p className="text-[13px] font-medium text-fg">{n.title}</p>
            )}
            {n.content && n.content !== n.url && <p className="mt-0.5 whitespace-pre-wrap break-words text-[13px] leading-5 text-fg-muted">{n.content}</p>}
            <p className="mt-1 text-[10px] text-fg-subtle">{new Date(n.createdAt).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}</p>
            <button onClick={() => remove(n)} aria-label="Supprimer" className="absolute right-2 top-2 rounded-md p-1 text-fg-subtle hover:bg-surface-active hover:text-danger sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer">
              <X className="size-3.5" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
