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

export const RISK_STATUS = { open: "Ouvert", mitigating: "En traitement", occurred: "Survenu", closed: "Clos" } as const;

export const RISK_LEVEL = {
  low: { label: "Faible", tone: "success" },
  medium: { label: "Modéré", tone: "info" },
  high: { label: "Élevé", tone: "warning" },
  critical: { label: "Critique", tone: "danger" },
} as const;

export const BUDGET_KIND = { expense: "Dépense", income: "Recette" } as const;

export const PROJECT_LOG_KIND = {
  decision: { label: "Décision", tone: "accent" },
  issue: { label: "Problème", tone: "danger" },
  change: { label: "Changement", tone: "warning" },
  lesson: { label: "Leçon apprise", tone: "success" },
} as const;

export const RACI_ROLE = {
  R: { label: "Réalise", tone: "accent" },
  A: { label: "Approuve", tone: "warning" },
  C: { label: "Consulté", tone: "info" },
  I: { label: "Informé", tone: "neutral" },
} as const;

export const HEALTH = {
  good: { label: "Bonne voie", tone: "success" },
  watch: { label: "À surveiller", tone: "warning" },
  critical: { label: "En difficulté", tone: "danger" },
} as const;

export const EVENT_KIND = {
  appointment: { label: "Rendez-vous", tone: "accent" },
  time_block: { label: "Créneau de travail", tone: "info" },
  deadline: { label: "Échéance", tone: "danger" },
} as const;

export const HABIT_FREQUENCY = { daily: "Chaque jour", weekly: "Chaque semaine", monthly: "Chaque mois" } as const;
export const STREAK_UNIT = { daily: "j", weekly: "sem.", monthly: "mois" } as const;
