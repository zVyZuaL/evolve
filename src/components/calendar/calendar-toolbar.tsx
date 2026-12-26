"use client";

import { useEffect, useRef } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Columns3, Plus, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { addDays, addMonths } from "@/lib/dates";
import { useUrlFilters } from "@/lib/use-url-filters";
import { useEventEditor } from "./event-editor";

export type CalendarView = "day" | "week" | "month";

export function NewEventButton() {
  const editor = useEventEditor();
  return (
    <Button variant="primary" onClick={() => editor.newEvent()}>
      <Plus /> Nouvel événement
    </Button>
  );
}

const STEP = { day: "Jour", week: "Semaine", month: "Mois" } as const;

export function CalendarToolbar({ view, date, title }: { view: CalendarView; date: string; title: string }) {
  const { params, set } = useUrlFilters();
  const editor = useEventEditor();
  const move = (n: number) => set({ date: view === "month" ? addMonths(`${date.slice(0, 7)}-01`, n) : addDays(date, view === "week" ? 7 * n : n) });

  // Lien « Ajouter un rendez-vous » venant d'une autre page
  const wantsNew = params.get("new") === "1";
  const opened = useRef(false);
  useEffect(() => {
    if (!wantsNew) opened.current = false;
    else if (!opened.current) {
      opened.current = true;
      editor.newEvent();
      set({ new: null });
    }
  }, [wantsNew, editor, set]);

  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-1">
        <Button size="sm" onClick={() => set({ date: null })}>Aujourd&apos;hui</Button>
        <Button size="sm" variant="ghost" aria-label={`${STEP[view]} : précédent`} onClick={() => move(-1)} className="px-1.5"><ChevronLeft /></Button>
        <Button size="sm" variant="ghost" aria-label={`${STEP[view]} : suivant`} onClick={() => move(1)} className="px-1.5"><ChevronRight /></Button>
        <h2 className="ml-1 text-sm font-medium first-letter:uppercase">{title}</h2>
      </div>
      <Segmented
        label="Vue du calendrier"
        value={view}
        onChange={(v) => set({ view: v === "week" ? null : v })}
        options={[
          { value: "day", label: "Jour", icon: Square },
          { value: "week", label: "Semaine", icon: Columns3 },
          { value: "month", label: "Mois", icon: CalendarDays },
        ]}
      />
    </div>
  );
}
