import Link from "next/link";
import { ChevronLeft, ChevronRight, Flag, Play } from "lucide-react";
import type { ProjectWithProgress } from "@/server/services/projects";
import { addDays, addMonths, startOfWeek } from "@/lib/dates";
import { cn } from "@/lib/utils";

type Item = { date: string; label: string; color: string | null; href: string; kind: "start" | "due" | "task" };
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** Vue calendrier mensuelle : débuts et échéances des projets, échéances de leurs tâches. */
export function ProjectCalendar({
  projects,
  tasks,
  month,
  today,
  hrefFor,
}: {
  projects: ProjectWithProgress[];
  tasks: { id: string; title: string; dueDate: string | null; projectId: string | null }[];
  month: string; // YYYY-MM
  today: string;
  hrefFor: (month: string) => string;
}) {
  const first = `${month}-01`;
  const gridStart = startOfWeek(first, 1);
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const byId = new Map(projects.map((p) => [p.id, p]));
  const items: Item[] = [];
  for (const p of projects) {
    if (p.startDate) items.push({ date: p.startDate, label: p.name, color: p.color, href: `/projects/${p.id}`, kind: "start" });
    if (p.dueDate) items.push({ date: p.dueDate, label: p.name, color: p.color, href: `/projects/${p.id}`, kind: "due" });
  }
  for (const t of tasks) {
    const p = t.projectId ? byId.get(t.projectId) : undefined;
    if (t.dueDate && p) items.push({ date: t.dueDate, label: t.title, color: p.color, href: `/projects/${p.id}`, kind: "task" });
  }
  const [y, m] = month.split("-").map(Number);
  const prev = addMonths(first, -1).slice(0, 7);
  const next = addMonths(first, 1).slice(0, 7);

  return (
    <div className="rounded-xl border border-border">
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <p className="text-sm font-medium capitalize">{MONTHS[m - 1]} {y}</p>
        <div className="flex items-center gap-1">
          <Link href={hrefFor(today.slice(0, 7))} className="rounded-md px-2 py-1 text-xs text-fg-muted hover:bg-surface-hover hover:text-fg">Aujourd&apos;hui</Link>
          <Link href={hrefFor(prev)} aria-label="Mois précédent" className="rounded-md p-1 text-fg-muted hover:bg-surface-hover hover:text-fg"><ChevronLeft className="size-4" /></Link>
          <Link href={hrefFor(next)} aria-label="Mois suivant" className="rounded-md p-1 text-fg-muted hover:bg-surface-hover hover:text-fg"><ChevronRight className="size-4" /></Link>
        </div>
      </div>
      <div className="grid grid-cols-7 border-b border-border text-center text-[10px] uppercase tracking-wide text-fg-subtle">
        {["lun", "mar", "mer", "jeu", "ven", "sam", "dim"].map((d) => (
          <div key={d} className="py-1.5">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d, i) => {
          const list = items.filter((it) => it.date === d);
          const inMonth = d.startsWith(month);
          return (
            <div key={d} className={cn("min-h-24 border-border p-1", i % 7 !== 6 && "border-r", i < 35 && "border-b", !inMonth && "bg-bg-subtle/60")}>
              <p className={cn("mb-1 flex size-5 items-center justify-center rounded-full text-[11px] tabular-nums", d === today ? "bg-accent text-white" : inMonth ? "text-fg-muted" : "text-fg-subtle/60")}>
                {Number(d.slice(8))}
              </p>
              <div className="flex flex-col gap-0.5">
                {list.slice(0, 3).map((it, j) => (
                  <Link
                    key={j}
                    href={it.href}
                    title={`${it.kind === "start" ? "Début" : it.kind === "due" ? "Échéance" : "Tâche"} : ${it.label}`}
                    className={cn("flex items-center gap-1 truncate rounded px-1 py-0.5 text-[10px] leading-3 hover:brightness-125", it.kind === "task" ? "text-fg-muted" : "font-medium text-fg")}
                    style={{ background: `color-mix(in srgb, ${it.color ?? "#6b6b76"} ${it.kind === "task" ? 12 : 24}%, transparent)` }}
                  >
                    {it.kind === "start" && <Play className="size-2.5 shrink-0" />}
                    {it.kind === "due" && <Flag className="size-2.5 shrink-0" />}
                    <span className="truncate">{it.label}</span>
                  </Link>
                ))}
                {list.length > 3 && <span className="px-1 text-[10px] text-fg-subtle">+{list.length - 3}</span>}
              </div>
            </div>
          );
        })}
      </div>
      <p className="flex gap-4 border-t border-border px-3 py-2 text-[10px] text-fg-subtle">
        <span className="flex items-center gap-1"><Play className="size-2.5" /> Début de projet</span>
        <span className="flex items-center gap-1"><Flag className="size-2.5" /> Échéance de projet</span>
        <span>Texte simple : échéance de tâche</span>
      </p>
    </div>
  );
}
