"use client";

import { useState } from "react";
import { TrendingUp } from "lucide-react";
import type { HabitTracking } from "@/server/services/habits";
import { ToolTitle } from "@/components/projects/tools/tool-title";
import { Card } from "@/components/ui/card";
import { addDays, formatDayShort } from "@/lib/dates";
import { cn } from "@/lib/utils";

/** Part des habitudes tenues, semaine par semaine. */
export function RegularityChart({ weeks }: { weeks: HabitTracking["weeks"] }) {
  const [active, setActive] = useState<number | null>(null);
  const range = (start: string) => `${formatDayShort(start)} au ${formatDayShort(addDays(start, 6))}`;
  const shown = active === null ? null : weeks[active];
  return (
    <Card className="p-4">
      <ToolTitle icon={TrendingUp} name="Régularité par semaine">Part de tes habitudes quotidiennes et hebdomadaires tenues, sur 12 semaines</ToolTitle>
      <div className="relative mt-6 pl-9">
        <div className="relative h-36">
          {[100, 50, 0].map((t) => (
            <div key={t} aria-hidden className="absolute inset-x-0 border-t border-border" style={{ bottom: `${t}%` }}>
              <span className="absolute -left-9 -top-2 w-8 text-right text-[10px] tabular-nums text-fg-subtle">{t} %</span>
            </div>
          ))}
          <div className="absolute inset-0 flex">
            {weeks.map((w, i) => (
              <button
                key={w.start}
                type="button"
                aria-label={`Semaine du ${range(w.start)} : ${w.rate === null ? "pas encore de suivi" : `${w.rate} %, ${w.done} sur ${w.expected}`}`}
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className="relative flex flex-1 items-end justify-center px-px"
              >
                {w.rate !== null && (
                  <span className={cn("relative block w-full max-w-6 rounded-t bg-accent transition-[filter]", active === i && "brightness-125")} style={{ height: `${w.rate}%` }}>
                    {i === weeks.length - 1 && active === null && <span className="absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] font-medium text-fg">{w.rate} %</span>}
                  </span>
                )}
              </button>
            ))}
          </div>
          {shown && active !== null && (
            <div role="status" className="pointer-events-none absolute -top-5 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border border-border bg-surface px-2.5 py-1.5 text-[11px] shadow-pop" style={{ left: `clamp(4.5rem, ${((active + 0.5) / weeks.length) * 100}%, calc(100% - 4.5rem))` }}>
              <p className="font-semibold text-fg">{shown.rate === null ? "Pas encore de suivi" : `${shown.rate} % (${shown.done} sur ${shown.expected})`}</p>
              <p className="text-fg-subtle">{range(shown.start)}</p>
            </div>
          )}
        </div>
        <div aria-hidden className="mt-1.5 flex text-[10px] text-fg-subtle">
          {weeks.map((w, i) => <span key={w.start} className="flex-1 whitespace-nowrap text-center">{(weeks.length - 1 - i) % 4 === 0 ? formatDayShort(w.start) : ""}</span>)}
        </div>
      </div>
      <details className="mt-3 text-xs text-fg-muted">
        <summary className="cursor-pointer text-[11px] text-fg-subtle hover:text-fg-muted">Voir les chiffres</summary>
        <table className="mt-2 w-full max-w-sm tabular-nums">
          <thead className="text-left text-[11px] text-fg-subtle"><tr><th className="font-normal">Semaine</th><th className="text-right font-normal">Réalisé</th><th className="text-right font-normal">Taux</th></tr></thead>
          <tbody>
            {weeks.filter((w) => w.rate !== null).reverse().map((w) => (
              <tr key={w.start}><td className="py-0.5">{range(w.start)}</td><td className="text-right">{w.done} sur {w.expected}</td><td className="text-right text-fg">{w.rate} %</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </Card>
  );
}
