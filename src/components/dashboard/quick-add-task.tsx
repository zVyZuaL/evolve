"use client";

import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { CalendarDays, Flag, FolderKanban, Loader2, Plus, Timer } from "lucide-react";
import { createTaskAction } from "@/app/actions/tasks";
import { PRIORITY, type PriorityKey } from "@/config/labels";
import { addDays, formatMinutes } from "@/lib/dates";
import { cn } from "@/lib/utils";

type ProjectOption = { id: string; name: string; color: string | null };

const selectCls =
  "h-7 cursor-pointer appearance-none rounded-md border border-border bg-bg-subtle pl-7 pr-2 text-[11px] text-fg-muted transition-colors hover:border-border-strong hover:text-fg focus:border-accent/60 focus:outline-none";

function Field({ icon: Icon, children }: { icon: typeof Flag; children: React.ReactNode }) {
  return (
    <div className="relative">
      <Icon className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-fg-subtle" />
      {children}
    </div>
  );
}

/** Ajout rapide : Entrée pour créer. Le jour choisi est conservé, les autres options sont réinitialisées. */
export function QuickAddTask({
  projects,
  today,
  defaultWhen = "today",
  projectId: fixedProject,
}: {
  projects: ProjectOption[];
  today: string;
  defaultWhen?: "today" | "tomorrow" | "none";
  /** Projet imposé (fiche projet) : le sélecteur est masqué */
  projectId?: string;
}) {
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<PriorityKey>("medium");
  const [projectId, setProjectId] = useState(fixedProject ?? "");
  const [when, setWhen] = useState<"today" | "tomorrow" | "none">(defaultWhen);
  const [estimate, setEstimate] = useState("");
  const [pending, start] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    start(async () => {
      const r = await createTaskAction({
        title,
        priority,
        projectId: projectId || null,
        scheduledDate: when === "today" ? today : when === "tomorrow" ? addDays(today, 1) : null,
        estimateMinutes: estimate ? Number(estimate) : null,
      });
      if (!r.ok) return void toast.error(r.error);
      setTitle("");
      setPriority("medium");
      setProjectId(fixedProject ?? "");
      setEstimate("");
      inputRef.current?.focus();
    });
  };

  return (
    <form onSubmit={submit} className="rounded-lg border border-border bg-bg-subtle/60 p-2 transition-colors focus-within:border-border-strong">
      <div className="flex items-center gap-2 px-1">
        {pending ? <Loader2 className="size-4 animate-spin text-fg-subtle" /> : <Plus className="size-4 text-fg-subtle" />}
        <input
          ref={inputRef}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ajouter une tâche…"
          aria-label="Titre de la nouvelle tâche"
          maxLength={300}
          data-quick-add
          className="h-7 flex-1 bg-transparent text-[13px] text-fg placeholder:text-fg-subtle focus:outline-none focus-visible:outline-none"
        />
      </div>
      <div className={cn("mt-1.5 flex flex-wrap items-center gap-1.5", !title && "max-sm:hidden")}>
        <Field icon={CalendarDays}>
          <select aria-label="Quand" value={when} onChange={(e) => setWhen(e.target.value as typeof when)} className={selectCls}>
            <option value="today">Aujourd&apos;hui</option>
            <option value="tomorrow">Demain</option>
            <option value="none">Sans date</option>
          </select>
        </Field>
        <Field icon={Flag}>
          <select aria-label="Priorité" value={priority} onChange={(e) => setPriority(e.target.value as PriorityKey)} className={selectCls}>
            {(Object.keys(PRIORITY) as PriorityKey[]).map((k) => (
              <option key={k} value={k}>{PRIORITY[k].label}</option>
            ))}
          </select>
        </Field>
        {!fixedProject && (
        <Field icon={FolderKanban}>
          <select aria-label="Projet" value={projectId} onChange={(e) => setProjectId(e.target.value)} className={cn(selectCls, "max-w-44")}>
            <option value="">Sans projet</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </Field>
        )}
        <Field icon={Timer}>
          <select aria-label="Durée estimée" value={estimate} onChange={(e) => setEstimate(e.target.value)} className={selectCls}>
            <option value="">Durée</option>
            {[15, 30, 45, 60, 90, 120, 180, 240].map((m) => (
              <option key={m} value={m}>{formatMinutes(m)}</option>
            ))}
          </select>
        </Field>
        <button
          type="submit"
          disabled={!title.trim() || pending}
          className="ml-auto h-7 rounded-md bg-accent px-3 text-[11px] font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-40 cursor-pointer"
        >
          Ajouter
        </button>
      </div>
    </form>
  );
}
