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
