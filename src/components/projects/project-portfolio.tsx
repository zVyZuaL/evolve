import Link from "next/link";
import { HeartPulse } from "lucide-react";
import type { PortfolioRow } from "@/server/services/pilotage";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { HEALTH, RISK_LEVEL } from "@/config/labels";
import { formatMoney, riskLevel } from "@/lib/pilotage";
import { formatMinutes, relativeDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { ToolTitle } from "./tools/tool-title";
import { tabHref } from "./tools/project-tabs";

const ORDER = { critical: 0, watch: 1, good: 2 } as const;

/** Vue portefeuille : la santé de tous les projets actifs, les plus fragiles en premier. */
export function ProjectPortfolio({ projects, today }: { projects: PortfolioRow[]; today: string }) {
  const rows = [...projects].sort((a, b) => ORDER[a.overview.health.level] - ORDER[b.overview.health.level]);
  const cell = "px-3 py-2.5 align-top";
  return (
    <div className="flex flex-col gap-3">
      <ToolTitle icon={HeartPulse} name="Tableau de bord du portefeuille">La santé de tous tes projets en cours, les plus fragiles en premier.</ToolTitle>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[920px] text-[13px]">
          <thead className="border-b border-border bg-bg-subtle text-left text-[11px] text-fg-subtle">
            <tr>
              {["Projet", "Santé", "Avancement", "Prochain jalon", "Risques", "Budget", "Temps passé"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ overview: o, ...p }) => (
              <tr key={p.id} className="border-b border-border last:border-0 hover:bg-surface-hover">
                <td className={cell}>
                  <Link href={tabHref(p.id, "overview")} className="flex items-center gap-2 font-medium text-fg hover:text-accent">
                    <span className="size-2 shrink-0 rounded-full" style={{ background: p.color ?? "var(--fg-subtle)" }} />
                    {p.name}
                  </Link>
                </td>
                <td className={cn(cell, "max-w-56")}>
                  <Badge tone={HEALTH[o.health.level].tone}>{HEALTH[o.health.level].label}</Badge>
                  {o.health.level !== "good" && <p className="mt-1 text-[11px] text-fg-subtle">{o.health.reasons.join(", ")}</p>}
                </td>
                <td className={cn(cell, "w-36")}>
                  <span className="text-xs tabular-nums text-fg-muted">{p.progress} %</span>
                  <Progress value={p.progress} className="mt-1.5" tone={p.progress === 100 ? "success" : "accent"} />
                </td>
                <td className={cn(cell, "text-fg-muted")}>
                  {o.nextMilestone ? (
                    <>
                      {o.nextMilestone.title}
                      <span className={cn("block text-[11px]", o.nextMilestone.dueDate < today ? "text-danger" : "text-fg-subtle")}>{relativeDay(o.nextMilestone.dueDate, today)}</span>
                    </>
                  ) : "—"}
                </td>
                <td className={cell}>{o.activeRisks ? <Badge tone={RISK_LEVEL[riskLevel(o.topRiskScore)].tone}>{o.activeRisks} · {RISK_LEVEL[riskLevel(o.topRiskScore)].label}</Badge> : <span className="text-fg-subtle">—</span>}</td>
                <td className={cn(cell, "whitespace-nowrap tabular-nums text-fg-muted")}>
                  {o.budgetCents !== null || o.forecastCents ? formatMoney(o.spentCents) : "—"}
                  {o.budgetCents !== null && <span className="block text-[11px] text-fg-subtle">sur {formatMoney(o.budgetCents)}</span>}
                </td>
                <td className={cn(cell, "whitespace-nowrap tabular-nums text-fg-muted")}>{o.loggedMinutes ? formatMinutes(o.loggedMinutes) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
