/** Libellés lisibles pour l'historique des modifications. */
const FIELD_LABELS: Record<string, string> = {
  title: "titre",
  description: "description",
  priority: "priorité",
  status: "statut",
  dueDate: "échéance",
  scheduledDate: "planification",
  projectId: "projet",
  category: "catégorie",
  estimateMinutes: "estimation",
  recurrence: "répétition",
  focus: "priorité du jour",
  name: "nom",
  objective: "objectif",
  startDate: "date de début",
  color: "couleur",
  milestoneId: "jalon",
  done: "état",
  probability: "probabilité",
  impact: "impact",
  mitigation: "plan d'action",
  owner: "responsable",
  reviewDate: "date de revue",
  label: "libellé",
  kind: "type",
  plannedCents: "montant prévu",
  actualCents: "montant réel",
  settled: "état",
  date: "date",
  role: "rôle",
  organization: "organisation",
  contact: "contact",
  influence: "influence",
  interest: "intérêt",
  notes: "notes",
  detail: "détail",
  closed: "état",
  charter: "cadrage",
  budgetCents: "enveloppe budgétaire",
  dependencies: "dépendances",
};

export function describeActivity(action: string, changes: Record<string, unknown> | null): string {
  switch (action) {
    case "create":
      return "Créée";
    case "complete":
      return "Terminée";
    case "reopen":
      return "Rouverte";
    case "delete":
      return "Supprimée";
    case "restore":
      return "Restaurée";
    case "update": {
      const keys = Object.keys(changes ?? {}).map((k) => FIELD_LABELS[k] ?? k);
      return keys.length ? `Modifiée : ${keys.join(", ")}` : "Modifiée";
    }
    default:
      return action;
  }
}

/** Préfixe affiché dans l'historique pour les éléments autres que les tâches. */
export const ENTITY_LABELS: Record<string, string> = {
  milestone: "Jalon",
  risk: "Risque",
  budget: "Budget",
  stakeholder: "Partie prenante",
  log: "Journal",
};
