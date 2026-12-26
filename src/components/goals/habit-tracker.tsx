"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, ChevronLeft, ChevronRight, Circle, Flame, Pencil, RotateCcw } from "lucide-react";
import type { Habit, HabitTracking } from "@/server/services/habits";
import { HABIT_ICONS } from "@/components/dashboard/habits-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { STREAK_UNIT } from "@/config/labels";
import { addDays, addMonths, formatDayLong, formatWeekdayShort } from "@/lib/dates";
import { useUrlFilters } from "@/lib/use-url-filters";
import { cn } from "@/lib/utils";
import { setHabitArchivedAction, setHabitDoneAction } from "@/app/actions/habits";
import { HabitDialog } from "./habit-dialog";

type Row = HabitTracking["rows"][number];

const rhythm = (h: Habit) => (h.frequency === "daily" ? "Chaque jour" : `${h.target} fois par ${h.frequency === "weekly" ? "semaine" : "mois"}`);

/** Suivi à la semaine ou au mois : une ligne par habitude, une case par jour. */
export function HabitTracker({ rows, days, period, date, today, title }: { rows: Row[]; days: string[]; period: "week" | "month"; date: string; today: string; title: string }) {
  const { set } = useUrlFilters();
  const move = (n: number) => {
    const next = period === "week" ? addDays(date, 7 * n) : addMonths(`${date.slice(0, 7)}-01`, n);
    set({ date: next > today ? null : next });
  };
  const month = period === "month";
  const scroller = useRef<HTMLDivElement>(null);
  // Sur petit écran, montre d'abord les jours récents
  const firstDay = days[0];
  useEffect(() => {
    const el = scroller.current;
    const head = el?.querySelector<HTMLElement>("[data-today]");
    if (el) el.scrollLeft = head ? head.offsetLeft + head.offsetWidth - el.clientWidth : 0;
  }, [firstDay, period]);
  return (
    <Card className="bg-surface p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" className="px-1.5" aria-label="Période précédente" onClick={() => move(-1)}><ChevronLeft /></Button>
          <Button size="sm" variant="ghost" className="px-1.5" aria-label="Période suivante" disabled={days[days.length - 1] >= today} onClick={() => move(1)}><ChevronRight /></Button>
          <h2 className="ml-1 text-sm font-medium first-letter:uppercase">{title}</h2>
        </div>
        <Segmented label="Période de suivi" value={period} onChange={(v) => set({ period: v === "week" ? null : v })} options={[{ value: "week", label: "Semaine" }, { value: "month", label: "Mois" }]} />
      </div>
      <div ref={scroller} className="relative overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 text-xs">
          <thead>
            <tr className="text-[10px] text-fg-subtle">
              <th scope="col" className="sticky left-0 z-10 bg-surface pb-2 text-left font-normal">Habitude</th>
              {days.map((d) => (
                <th key={d} scope="col" data-today={d === today || undefined} className={cn(month ? "min-w-7 sm:min-w-5" : "min-w-7", "pb-2 text-center font-normal", d === today && "text-fg")}>
                  <span className="block">{month ? formatWeekdayShort(d).slice(0, 1) : formatWeekdayShort(d)}</span>
                  <span className={cn("tabular-nums", d === today && "font-semibold")}>{Number(d.slice(8))}</span>
                </th>
              ))}
              <th scope="col" className="pb-2 pl-3 text-right font-normal">Série</th>
              <th scope="col" className="pb-2 pl-3 text-right font-normal">Record</th>
              <th scope="col" className="pb-2 pl-3 text-right font-normal">30 jours</th>
              <th />
            </tr>
          </thead>
          <tbody>{rows.map((r) => <TrackerRow key={r.habit.id} row={r} days={days} today={today} month={month} />)}</tbody>
        </table>
      </div>
      <p className="mt-3 text-[11px] text-fg-subtle">Touche une case pour cocher ou décocher un jour, même passé. « 30 jours » : part de ton rythme tenue sur les 30 derniers jours.</p>
    </Card>
  );
}

function TrackerRow({ row, days, today, month }: { row: Row; days: string[]; today: string; month: boolean }) {
  const { habit } = row;
  const [editing, setEditing] = useState(false);
  const Icon = HABIT_ICONS[habit.icon] ?? Circle;
  const unit = STREAK_UNIT[habit.frequency];
  return (
    <tr className="group">
      <th scope="row" className="sticky left-0 z-10 border-t border-border bg-surface py-2 pr-3 text-left font-normal">
        <span className="flex items-center gap-2">
          <Icon className="size-3.5 shrink-0 text-fg-muted" />
          <span className={cn("min-w-0", month ? "w-24 sm:w-28" : "w-24 sm:w-auto")}>
            <span className="block truncate text-[13px] text-fg" title={habit.name}>{habit.name}</span>
            <span className="block truncate text-[10px] text-fg-subtle">
              {habit.frequency === "daily" ? rhythm(habit) : `${row.periodCount}/${habit.target} ${habit.frequency === "weekly" ? "cette semaine" : "ce mois"}`}
            </span>
          </span>
        </span>
      </th>
      {days.map((d) => (
        <td key={d} className={cn("border-t border-border text-center", month ? "p-0.5 sm:p-px" : "p-0.5")}>
          <DayCell habit={habit} day={d} done={row.days.includes(d)} today={today} small={month} />
        </td>
      ))}
      <td className="whitespace-nowrap border-t border-border pl-3 text-right tabular-nums text-fg">
        {row.current > 0 && <Flame className="mr-0.5 inline size-3 text-warning" />}{row.current} {unit}
      </td>
      <td className="whitespace-nowrap border-t border-border pl-3 text-right tabular-nums text-fg-muted">{row.best} {unit}</td>
      <td className="whitespace-nowrap border-t border-border pl-3 text-right tabular-nums text-fg-muted">{row.rate30 === null ? "–" : `${row.rate30} %`}</td>
      <td className="border-t border-border pl-1 text-right">
        <Button variant="ghost" size="sm" className="px-1.5" aria-label={`Modifier « ${habit.name} »`} onClick={() => setEditing(true)}><Pencil /></Button>
        <HabitDialog habit={habit} open={editing} onOpenChange={setEditing} />
      </td>
    </tr>
  );
}

function DayCell({ habit, day, done: saved, today, small }: { habit: Habit; day: string; done: boolean; today: string; small: boolean }) {
  const [, start] = useTransition();
  const [done, setDone] = useOptimistic(saved);
  const future = day > today;
  const label = `${habit.name}, ${formatDayLong(day)} : ${done ? "fait" : "pas fait"}`;
  return (
    <button
      type="button"
      disabled={future}
      aria-pressed={done}
      aria-label={label}
      title={label}
      onClick={() =>
        start(async () => {
          setDone(!done);
          const r = await setHabitDoneAction(habit.id, !done, day);
          if (!r.ok) toast.error(r.error);
        })
      }
      className={cn(
        "mx-auto flex size-7 items-center justify-center rounded-md border transition-colors cursor-pointer disabled:cursor-default disabled:opacity-30",
        small && "sm:size-5 sm:rounded",
        done ? "border-transparent bg-success text-white hover:brightness-110" : "border-border bg-bg-subtle hover:border-border-strong",
        day === today && !done && "border-accent/70",
      )}
    >
      {done && <Check className="size-3.5" strokeWidth={2.5} />}
    </button>
  );
}

export function ArchivedHabits({ habits }: { habits: Habit[] }) {
  const [pending, start] = useTransition();
  if (!habits.length) return null;
  return (
    <details className="text-xs text-fg-muted">
      <summary className="cursor-pointer text-fg-subtle hover:text-fg-muted">Habitudes arrêtées ({habits.length})</summary>
      <ul className="mt-2 flex flex-wrap gap-2">
        {habits.map((h) => (
          <li key={h.id} className="flex items-center gap-1 rounded-lg border border-border py-1 pl-3 pr-1">
            {h.name}
            <Button
              size="sm"
              variant="ghost"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await setHabitArchivedAction(h.id, false);
                  if (!r.ok) toast.error(r.error);
                })
              }
            >
              <RotateCcw /> Reprendre
            </Button>
          </li>
        ))}
      </ul>
    </details>
  );
}
