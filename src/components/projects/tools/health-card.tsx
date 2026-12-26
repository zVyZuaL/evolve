import Link from "next/link";
import type { ProjectOverview } from "@/server/services/pilotage";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { HEALTH, RISK_LEVEL } from "@/config/labels";
import { formatMoney, riskLevel } from "@/lib/pilotage";
import { formatMinutes, relativeDay } from "@/lib/dates";
import { tabHref, type ProjectTab } from "./project-tabs";

/** Santé du projet en un coup d'œil ; chaque indicateur ouvre l'outil correspondant. */
export function HealthCard({ id, overview: o, today }: { id: string; overview: ProjectOverview; today: string }) {
  const items: { tab: ProjectTab; label: string; value: string; hint: string }[] = [
    {
      tab: "planning",
      label: "Prochain jalon",
      value: o.nextMilestone?.title ?? (o.milestonesTotal ? "Tous atteints" : "Aucun jalon"),
      hint: o.nextMilestone ? relativeDay(o.nextMilestone.dueDate, today) : `${o.milestonesDone} sur ${o.milestonesTotal}`,
    },
    { tab: "risks", label: "Risques actifs", value: String(o.activeRisks), hint: o.activeRisks ? `Le plus fort : ${RISK_LEVEL[riskLevel(o.topRiskScore)].label.toLowerCase()}` : "Rien à signaler" },
    { tab: "budget", label: "Dépensé", value: formatMoney(o.spentCents), hint: o.budgetCents === null ? "Sans enveloppe" : `sur ${formatMoney(o.budgetCents)}` },
    { tab: "tracking", label: "Temps passé", value: o.loggedMinutes ? formatMinutes(o.loggedMinutes) : "0 h", hint: `${o.openIssues} problème${o.openIssues > 1 ? "s" : ""} ouvert${o.openIssues > 1 ? "s" : ""}` },
  ];
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2 px-4 pt-4">
        <h2 className="text-[13px] font-medium text-fg-muted">Santé du projet</h2>
        <Badge tone={HEALTH[o.health.level].tone}>{HEALTH[o.health.level].label}</Badge>
        <span className="text-xs text-fg-subtle">{o.health.reasons.join(" · ")}</span>
      </div>
      <div className="grid grid-cols-2 gap-1 p-2 lg:grid-cols-4">
        {items.map((i) => (
          <Link key={i.tab} href={tabHref(id, i.tab)} scroll={false} className="min-w-0 rounded-lg px-2 py-2 transition-colors hover:bg-surface-hover">
            <p className="text-[11px] text-fg-subtle">{i.label}</p>
            <p className="mt-0.5 truncate text-sm font-medium tabular-nums text-fg">{i.value}</p>
            <p className="mt-0.5 truncate text-[11px] text-fg-subtle">{i.hint}</p>
          </Link>
        ))}
      </div>
    </Card>
  );
}
