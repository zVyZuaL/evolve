"use client";

import { Plus } from "lucide-react";
import type { DayItem } from "@/server/services/calendar";
import type { EventView } from "@/lib/calendar";
import { formatDayLong, formatDayShort, formatWeekdayShort } from "@/lib/dates";
import { useUrlFilters } from "@/lib/use-url-filters";
import { cn } from "@/lib/utils";
import { EventChip, ItemChip } from "./chips";
import { useEventEditor } from "./event-editor";

const MAX = 4;
const DOT = { appointment: "bg-accent", time_block: "bg-info", deadline: "bg-danger" } as const;

/** Vue mois. Sur mobile, chaque jour montre des points ; le toucher ouvre la journée. */
export function MonthGrid({ days, month, today, events, items }: { days: string[]; month: string; today: string; events: EventView[]; items: DayItem[] }) {
  const { set } = useUrlFilters();
  const editor = useEventEditor();
  return (
    <div className="overflow-hidden rounded-xl border border-border">
      <div className="grid grid-cols-7 border-b border-border bg-bg-subtle text-center text-[11px] text-fg-subtle">
        {days.slice(0, 7).map((d) => <div key={d} className="py-1.5">{formatWeekdayShort(d)}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-px bg-border">
        {days.map((d) => {
          const dayEvents = events.filter((e) => e.day <= d && e.lastDay >= d);
          const dayItems = items.filter((i) => i.date === d);
          const total = dayEvents.length + dayItems.length;
          const room = total > MAX ? MAX - 1 : MAX;
          const inMonth = d.startsWith(month);
          const openDay = () => set({ view: "day", date: d });
          return (
            <div key={d} className={cn("group relative min-h-16 min-w-0 p-1 sm:min-h-28", inMonth ? "bg-surface" : "bg-bg-subtle")}>
              <div className="flex items-center justify-between">
                <button
                  onClick={openDay}
                  aria-label={`Voir le ${formatDayLong(d)}${total ? `, ${total} élément${total > 1 ? "s" : ""}` : ""}`}
                  className={cn("flex size-6 items-center justify-center rounded-full text-[11px] tabular-nums cursor-pointer after:absolute after:inset-0 sm:after:hidden", d === today ? "bg-accent text-white" : cn("hover:bg-surface-hover", inMonth ? "text-fg" : "text-fg-subtle"))}
                >
                  {Number(d.slice(8))}
                </button>
                <button
                  onClick={() => editor.newEvent({ date: d })}
                  aria-label={`Ajouter le ${formatDayShort(d)}`}
                  className="hidden rounded p-0.5 text-fg-subtle opacity-0 hover:bg-surface-hover hover:text-fg focus-visible:opacity-100 group-hover:opacity-100 sm:block cursor-pointer"
                >
                  <Plus className="size-3.5" />
                </button>
              </div>
              <div className="mt-1 hidden flex-col gap-0.5 sm:flex">
                {dayEvents.slice(0, room).map((e) => <EventChip key={e.key} event={e} showTime={e.day === d} />)}
                {dayItems.slice(0, Math.max(0, room - dayEvents.length)).map((i) => <ItemChip key={i.key} item={i} />)}
                {total > MAX && <button onClick={openDay} className="px-1 text-left text-[10px] text-fg-muted hover:text-fg cursor-pointer">+{total - room} autres</button>}
              </div>
              <div aria-hidden className="mt-1 flex flex-wrap gap-0.5 px-1 sm:hidden">
                {dayEvents.slice(0, 4).map((e) => <span key={e.key} className={cn("size-1.5 rounded-full", DOT[e.kind])} />)}
                {dayItems.slice(0, Math.max(0, 6 - dayEvents.length)).map((i) => <span key={i.key} className="size-1.5 rounded-full bg-fg-subtle" />)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
