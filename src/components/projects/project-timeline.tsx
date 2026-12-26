import Link from "next/link";
import { GanttChart } from "lucide-react";
import type { ProjectWithProgress } from "@/server/services/projects";
import { addMonths, diffDays, formatDayShort } from "@/lib/dates";
import { PROJECT_STATUS } from "@/config/labels";
import { ToolTitle } from "./tools/tool-title";

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** Vue chronologique (Gantt) : une barre par projet, de la date de début à l'échéance. */
export function ProjectTimeline({ projects, today }: { projects: ProjectWithProgress[]; today: string }) {
  const dated = projects.filter((p) => p.startDate || p.dueDate);
  const undated = projects.filter((p) => !p.startDate && !p.dueDate);
  const dates = dated.flatMap((p) => [p.startDate, p.dueDate]).filter(Boolean) as string[];
  const minDate = [today, ...dates].sort()[0];
  const maxDate = [addMonths(today, 2), ...dates].sort().at(-1)!;
  const rangeStart = `${minDate.slice(0, 7)}-01`;
  const rangeEnd = addMonths(`${maxDate.slice(0, 7)}-01`, 1);
  const total = diffDays(rangeEnd, rangeStart);
  const pct = (d: string) => (diffDays(d, rangeStart) / total) * 100;
  const months: string[] = [];
  for (let m = rangeStart; m < rangeEnd; m = addMonths(m, 1)) months.push(m);

  return (
    <div className="flex flex-col gap-3">
      <ToolTitle icon={GanttChart} name="Diagramme de Gantt des projets">Une barre par projet, de son début à son échéance. Pour le détail des tâches, ouvre l&apos;onglet Planning d&apos;un projet.</ToolTitle>
      <div className="overflow-x-auto rounded-xl border border-border">
        <div style={{ minWidth: Math.max(640, months.length * 90) }}>
          <div className="relative flex border-b border-border pl-44 text-[10px] uppercase tracking-wide text-fg-subtle">
            {months.map((m) => (
              <div key={m} className="border-l border-border py-1.5 pl-1.5" style={{ width: `${(diffDays(addMonths(m, 1), m) / total) * 100}%` }}>
                {MONTHS[Number(m.slice(5, 7)) - 1]} {m.slice(2, 4)}
              </div>
            ))}
          </div>
          <div className="relative">
            <div aria-hidden className="pointer-events-none absolute inset-y-0 left-44 right-0">
              <div className="absolute inset-y-0 w-px bg-accent/70" style={{ left: `${pct(today)}%` }} title="Aujourd'hui" />
            </div>
            {dated.length === 0 && <p className="py-10 text-center text-sm text-fg-subtle">Ajoute des dates de début et d&apos;échéance à tes projets pour les voir ici.</p>}
            {dated.map((p) => {
              const s = p.startDate ?? p.dueDate!;
              const e = p.dueDate ?? addMonths(s, 1);
              const left = pct(s);
              const width = Math.max(1.2, pct(e) - left);
              return (
                <div key={p.id} className="flex h-11 items-center border-b border-border last:border-0 hover:bg-surface-hover/50">
                  <Link href={`/projects/${p.id}`} className="w-44 shrink-0 truncate px-3 text-[13px] text-fg hover:text-accent">
                    {p.name}
                  </Link>
                  <div className="relative h-full flex-1">
                    <Link
                      href={`/projects/${p.id}`}
                      title={`${p.name} · ${p.startDate ? formatDayShort(p.startDate) : "?"} → ${p.dueDate ? formatDayShort(p.dueDate) : "?"} · ${PROJECT_STATUS[p.status]} · ${p.progress} %`}
                      className="absolute top-1/2 h-6 -translate-y-1/2 overflow-hidden rounded-md border transition hover:brightness-125"
                      style={{
                        left: `${left}%`,
                        width: `${width}%`,
                        borderColor: `color-mix(in srgb, ${p.color ?? "#6b6b76"} 55%, transparent)`,
                        background: `color-mix(in srgb, ${p.color ?? "#6b6b76"} 18%, transparent)`,
                      }}
                    >
                      <div className="h-full" style={{ width: `${p.progress}%`, background: `color-mix(in srgb, ${p.color ?? "#6b6b76"} 45%, transparent)` }} />
                      <span className="absolute inset-0 flex items-center truncate px-2 text-[10px] font-medium text-fg">{p.progress} %</span>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {undated.length > 0 && (
        <p className="text-xs text-fg-subtle">
          Sans dates : {undated.map((p, i) => (
            <span key={p.id}>
              {i > 0 && ", "}
              <Link href={`/projects/${p.id}`} className="text-fg-muted hover:text-fg">{p.name}</Link>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
