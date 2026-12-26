/** Règles de pilotage partagées entre le serveur et l'interface : criticité, budget, santé. */

export type RiskLevel = "low" | "medium" | "high" | "critical";

export function riskLevel(score: number): RiskLevel {
  if (score >= 15) return "critical";
  if (score >= 10) return "high";
  if (score >= 5) return "medium";
  return "low";
}

/** Un risque clos ou déjà survenu ne compte plus dans l'exposition. */
export const isActiveRisk = (status: string) => status === "open" || status === "mitigating";

type BudgetLine = { kind: "expense" | "income"; plannedCents: number; actualCents: number; settled: boolean };

/** Montant final attendu : le réel si la ligne est soldée, sinon le plus élevé du prévu et du réel. */
export const lineForecast = (l: BudgetLine) => (l.settled ? l.actualCents : Math.max(l.plannedCents, l.actualCents));

export function budgetTotals(lines: BudgetLine[]) {
  const sum = (kind: BudgetLine["kind"]) => {
    const list = lines.filter((l) => l.kind === kind);
    return {
      planned: list.reduce((s, l) => s + l.plannedCents, 0),
      actual: list.reduce((s, l) => s + l.actualCents, 0),
      forecast: list.reduce((s, l) => s + lineForecast(l), 0),
    };
  };
  return { expense: sum("expense"), income: sum("income") };
}

export type HealthLevel = "good" | "watch" | "critical";
export type HealthInput = {
  done: boolean;
  projectOverdue: boolean;
  overdueTasks: number;
  lateMilestones: number;
  topRiskScore: number;
  budgetCents: number | null;
  forecastCents: number;
  openIssues: number;
};

/** État de santé et raisons, de la plus grave à la moins grave. */
export function projectHealth(i: HealthInput): { level: HealthLevel; reasons: string[] } {
  if (i.done) return { level: "good", reasons: ["Projet terminé"] };
  const critical: string[] = [];
  const watch: string[] = [];
  const n = (x: number, one: string, many: string) => `${x} ${x > 1 ? many : one}`;
  if (i.projectOverdue) critical.push("Échéance du projet dépassée");
  if (i.lateMilestones) critical.push(n(i.lateMilestones, "jalon en retard", "jalons en retard"));
  const top = riskLevel(i.topRiskScore);
  if (top === "critical") critical.push("Risque critique non maîtrisé");
  else if (top === "high") watch.push("Risque élevé à surveiller");
  if (i.budgetCents !== null) {
    if (i.forecastCents > i.budgetCents) critical.push("Dépassement de budget prévu");
    else if (i.forecastCents > 0 && i.forecastCents >= i.budgetCents * 0.9) watch.push("Budget presque entièrement engagé");
  }
  if (i.overdueTasks) watch.push(n(i.overdueTasks, "tâche en retard", "tâches en retard"));
  if (i.openIssues) watch.push(n(i.openIssues, "problème ouvert", "problèmes ouverts"));
  if (critical.length) return { level: "critical", reasons: [...critical, ...watch] };
  if (watch.length) return { level: "watch", reasons: watch };
  return { level: "good", reasons: ["Aucun point d'attention"] };
}

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 2 });
export const formatMoney = (cents: number) => euros.format(cents / 100);

/** « 1 250,50 » → 125050 ; null si vide ; NaN si illisible. */
export function parseMoney(raw: string): number | null {
  const s = raw.replace(/[\s€]/g, "").replace(",", ".");
  if (!s) return null;
  return /^\d+(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : NaN;
}

/** Position dans la matrice influence / intérêt. */
export function stakeholderStrategy(influence: number, interest: number): string {
  if (influence >= 3) return interest >= 3 ? "Gérer de près" : "Garder satisfait";
  return interest >= 3 ? "Tenir informé" : "Surveiller";
}
