"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, CalendarRange, CheckCheck, Inbox, ListTodo, Search, Sun, Sunrise, X } from "lucide-react";
import { Segmented } from "@/components/ui/segmented";
import { PRIORITY, type PriorityKey } from "@/config/labels";
import { cn } from "@/lib/utils";

import type { TaskViewKey } from "@/config/task-views";

export const TASK_VIEWS: { value: TaskViewKey; label: string; icon: typeof Sun }[] = [
  { value: "today", label: "Aujourd'hui", icon: Sun },
  { value: "week", label: "Semaine", icon: CalendarRange },
  { value: "overdue", label: "En retard", icon: AlertTriangle },
  { value: "upcoming", label: "À venir", icon: Sunrise },
  { value: "nodate", label: "Sans date", icon: Inbox },
  { value: "all", label: "Toutes", icon: ListTodo },
  { value: "done", label: "Terminées", icon: CheckCheck },
];

/** Filtres stockés dans l'URL : partageables, conservés au rechargement et dans l'historique. */
export function TaskFilters({
  counts,
  projects,
  categories,
}: {
  counts: Partial<Record<TaskViewKey, number>>;
  projects: { id: string; name: string }[];
  categories: string[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [, start] = useTransition();
  const view = (params.get("view") as TaskViewKey) ?? "today";
  const priorities = (params.get("priority")?.split(",").filter(Boolean) ?? []) as PriorityKey[];
  const [q, setQ] = useState(params.get("q") ?? "");

  const set = (patch: Record<string, string | null>) => {
    // Toujours partir de l'URL actuelle : évite d'écraser un changement encore en cours
    const next = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    start(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
  };

  // Recherche avec un léger délai pendant la frappe
  useEffect(() => {
    if ((params.get("q") ?? "") === q) return;
    const t = setTimeout(() => set({ q: q.trim() || null }), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const togglePriority = (p: PriorityKey) => {
    const nextP = priorities.includes(p) ? priorities.filter((x) => x !== p) : [...priorities, p];
    set({ priority: nextP.join(",") || null });
  };

  const active = priorities.length > 0 || params.get("project") || params.get("category") || params.get("q");

  return (
    <div className="flex flex-col gap-3">
      <Segmented
        label="Vues des tâches"
        value={view}
        onChange={(v) => set({ view: v === "today" ? null : v })}
        options={TASK_VIEWS.map((v) => ({ ...v, count: v.value === "done" || v.value === "all" ? undefined : counts[v.value] }))}
      />
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1 sm:max-w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-subtle" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Rechercher…"
            aria-label="Rechercher une tâche"
            className="h-8 w-full rounded-lg border border-border bg-bg-subtle pl-8 pr-3 text-[13px] text-fg placeholder:text-fg-subtle transition-colors hover:border-border-strong focus:border-accent/60 focus:outline-none"
          />
        </div>
        <div className="flex gap-1" role="group" aria-label="Filtrer par priorité">
          {(Object.keys(PRIORITY) as PriorityKey[]).map((p) => (
            <button
              key={p}
              onClick={() => togglePriority(p)}
              aria-pressed={priorities.includes(p)}
              className={cn(
                "h-8 rounded-lg border px-2.5 text-xs transition-colors cursor-pointer",
                priorities.includes(p) ? "border-accent/50 bg-accent-soft text-fg" : "border-border text-fg-subtle hover:border-border-strong hover:text-fg-muted",
              )}
            >
              {PRIORITY[p].label}
            </button>
          ))}
        </div>
        <select
          aria-label="Filtrer par projet"
          value={params.get("project") ?? ""}
          onChange={(e) => set({ project: e.target.value || null })}
          className="h-8 cursor-pointer rounded-lg border border-border bg-bg-subtle px-2.5 text-xs text-fg-muted hover:border-border-strong focus:outline-none"
        >
          <option value="">Tous les projets</option>
          <option value="none">Sans projet</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        {categories.length > 0 && (
          <select
            aria-label="Filtrer par catégorie"
            value={params.get("category") ?? ""}
            onChange={(e) => set({ category: e.target.value || null })}
            className="h-8 cursor-pointer rounded-lg border border-border bg-bg-subtle px-2.5 text-xs text-fg-muted hover:border-border-strong focus:outline-none"
          >
            <option value="">Toutes catégories</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        )}
        {active && (
          <button
            onClick={() => {
              setQ("");
              set({ priority: null, project: null, category: null, q: null });
            }}
            className="flex h-8 items-center gap-1 rounded-lg px-2 text-xs text-fg-subtle hover:text-fg cursor-pointer"
          >
            <X className="size-3.5" /> Effacer les filtres
          </button>
        )}
      </div>
    </div>
  );
}

