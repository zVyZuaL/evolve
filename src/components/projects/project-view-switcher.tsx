"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, Columns3, GanttChart, List } from "lucide-react";
import { Segmented } from "@/components/ui/segmented";
import { PROJECT_CATEGORY } from "@/config/labels";

export type ProjectView = "kanban" | "list" | "calendar" | "timeline";

export function ProjectViewSwitcher() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [, start] = useTransition();
  const set = (patch: Record<string, string | null>) => {
    // Toujours partir de l'URL actuelle : évite d'écraser un changement encore en cours
    const next = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    start(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented<ProjectView>
        label="Vue des projets"
        value={(params.get("view") as ProjectView) ?? "kanban"}
        onChange={(v) => set({ view: v === "kanban" ? null : v })}
        options={[
          { value: "kanban", label: "Kanban", icon: Columns3 },
          { value: "list", label: "Liste", icon: List },
          { value: "calendar", label: "Calendrier", icon: CalendarDays },
          { value: "timeline", label: "Chronologie", icon: GanttChart },
        ]}
      />
      <select
        aria-label="Filtrer par catégorie"
        value={params.get("category") ?? ""}
        onChange={(e) => set({ category: e.target.value || null })}
        className="h-8 cursor-pointer rounded-lg border border-border bg-bg-subtle px-2.5 text-xs text-fg-muted hover:border-border-strong focus:outline-none"
      >
        <option value="">Toutes les catégories</option>
        {Object.entries(PROJECT_CATEGORY).map(([k, v]) => (
          <option key={k} value={k}>{v}</option>
        ))}
      </select>
    </div>
  );
}
