import type { DashboardData } from "@/server/services/dashboard";
import { cn } from "@/lib/utils";
import { addDays } from "@/lib/dates";

/** Résumé en une ligne de ce qui demande de l'attention. */
export function AttentionBar({ data }: { data: DashboardData }) {
  const overdue = data.deadlines.filter((d) => d.overdue).length;
  const dueSoon = data.deadlines.filter((d) => !d.overdue && d.date <= addDays(data.today, 3)).length;
  const remainingFocus = data.focus.filter((t) => t.status !== "done").length;
  const habitsLeft = data.habits.filter((h) => !h.doneToday).length;

  const items: { text: string; tone: "danger" | "warning" | "neutral" }[] = [];
  if (overdue) items.push({ text: `${overdue} en retard`, tone: "danger" });
  if (dueSoon) items.push({ text: `${dueSoon} échéance${dueSoon > 1 ? "s" : ""} sous 3 jours`, tone: "warning" });
  if (data.focus.length < 3) items.push({ text: `${3 - data.focus.length} priorité${3 - data.focus.length > 1 ? "s" : ""} à choisir`, tone: "neutral" });
  else if (remainingFocus) items.push({ text: `${remainingFocus} priorité${remainingFocus > 1 ? "s" : ""} restante${remainingFocus > 1 ? "s" : ""}`, tone: "neutral" });
  if (data.todayEvents.length) items.push({ text: `${data.todayEvents.length} rendez-vous`, tone: "neutral" });
  if (habitsLeft) items.push({ text: `${habitsLeft} habitude${habitsLeft > 1 ? "s" : ""} à faire`, tone: "neutral" });

  if (!items.length) return <p className="mt-2 text-sm text-fg-subtle">Tout est sous contrôle. Belle journée.</p>;
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-fg-subtle">
      {items.map((it, i) => (
        <span key={it.text} className="flex items-center gap-2">
          {i > 0 && <span className="text-border-strong">·</span>}
          <span className={cn(it.tone === "danger" && "text-danger", it.tone === "warning" && "text-warning")}>{it.text}</span>
        </span>
      ))}
    </p>
  );
}
