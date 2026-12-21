export const PRIORITY = {
  urgent: { label: "Urgente", tone: "danger" },
  high: { label: "Haute", tone: "warning" },
  medium: { label: "Moyenne", tone: "info" },
  low: { label: "Basse", tone: "neutral" },
} as const;

export type PriorityKey = keyof typeof PRIORITY;

export const PROJECT_CATEGORY = {
  professional: "Professionnel",
  entrepreneurial: "Entrepreneurial",
  associative: "Associatif",
  academic: "Académique",
  personal: "Personnel",
} as const;

export const PROJECT_STATUS = {
  todo: "À faire",
  in_progress: "En cours",
  paused: "En pause",
  done: "Terminé",
} as const;

export const GOAL_HORIZON = { short: "Court terme", medium: "Moyen terme", long: "Long terme" } as const;
