import { z } from "zod";

/**
 * Schéma de modification partielle. `.partial()` seul réinjecte les valeurs par défaut pour
 * les champs absents (ex. priorité « moyenne ») et écraserait les données existantes.
 */
function patchOf<S extends z.ZodRawShape>(schema: z.ZodObject<S>) {
  const shape = Object.fromEntries(
    Object.entries(schema.shape).map(([k, v]) => [k, v instanceof z.ZodDefault ? v.unwrap() : v]),
  ) as unknown as S;
  return z.object(shape).partial();
}

export const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date attendue au format AAAA-MM-JJ");
export const priorityEnum = z.enum(["low", "medium", "high", "urgent"]);
export const taskStatusEnum = z.enum(["todo", "in_progress", "done", "cancelled"]);
export const projectCategoryEnum = z.enum(["professional", "entrepreneurial", "associative", "academic", "personal"]);
export const projectStatusEnum = z.enum(["todo", "in_progress", "paused", "done"]);

export const taskCreateSchema = z.object({
  title: z.string().trim().min(1, "Le titre est obligatoire").max(300),
  description: z.string().max(10_000).nullish(),
  projectId: z.uuid().nullish(),
  goalId: z.uuid().nullish(),
  category: z.string().max(60).nullish(),
  priority: priorityEnum.default("medium"),
  status: taskStatusEnum.default("todo"),
  milestoneId: z.uuid().nullish(),
  startDate: dateStr.nullish(),
  dueDate: dateStr.nullish(),
  scheduledDate: dateStr.nullish(),
  estimateMinutes: z.number().int().min(1).max(24 * 60).nullish(),
  recurrence: z.string().max(200).nullish(),
});
export type TaskCreateInput = z.input<typeof taskCreateSchema>;

export const taskUpdateSchema = patchOf(taskCreateSchema);
export type TaskUpdateInput = z.input<typeof taskUpdateSchema>;

export const noteCreateSchema = z.object({
  title: z.string().trim().max(300).nullish(),
  content: z.string().trim().min(1, "La note est vide").max(50_000),
  kind: z.enum(["quick", "idea", "note", "reflection", "info", "resource", "link", "meeting", "concept"]).default("note"),
  url: z.url().nullish(),
  projectId: z.uuid().nullish(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
});
export type NoteCreateInput = z.input<typeof noteCreateSchema>;

export const projectCreateSchema = z
  .object({
    name: z.string().trim().min(1, "Le nom est obligatoire").max(200),
    description: z.string().max(20_000).nullish(),
    category: projectCategoryEnum.default("personal"),
    objective: z.string().max(2_000).nullish(),
    startDate: dateStr.nullish(),
    dueDate: dateStr.nullish(),
    priority: priorityEnum.default("medium"),
    status: projectStatusEnum.default("todo"),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Couleur invalide").nullish(),
  })
  .refine((p) => !p.startDate || !p.dueDate || p.startDate <= p.dueDate, {
    message: "L'échéance doit être après la date de début",
    path: ["dueDate"],
  });
export type ProjectCreateInput = z.input<typeof projectCreateSchema>;

export const projectUpdateSchema = z.object({
  name: z.string().trim().min(1, "Le nom est obligatoire").max(200).optional(),
  description: z.string().max(20_000).nullish(),
  category: projectCategoryEnum.optional(),
  objective: z.string().max(2_000).nullish(),
  startDate: dateStr.nullish(),
  dueDate: dateStr.nullish(),
  priority: priorityEnum.optional(),
  status: projectStatusEnum.optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Couleur invalide").nullish(),
});
export type ProjectUpdateInput = z.input<typeof projectUpdateSchema>;

/* Pilotage de projet : un schéma par registre */

const longText = z.string().trim().max(10_000).nullish();
const shortText = z.string().trim().max(200).nullish();
const title = (msg: string) => z.string().trim().min(1, msg).max(300);
const scale = z.number().int().min(1, "Valeur entre 1 et 5").max(5, "Valeur entre 1 et 5").default(3);
const cents = z.number("Montant invalide").int("Montant invalide").min(0, "Le montant doit être positif").max(1_000_000_000, "Montant trop élevé");

export const charterSchema = z
  .object({
    context: longText,
    scopeIn: longText,
    scopeOut: longText,
    deliverables: longText,
    successCriteria: longText,
    constraints: longText,
    strengths: longText,
    weaknesses: longText,
    opportunities: longText,
    threats: longText,
    budgetCents: cents.nullish(),
  })
  .partial();
export type CharterInput = z.input<typeof charterSchema>;

export const projectItemSchemas = {
  milestone: z.object({
    title: title("Le nom du jalon est obligatoire"),
    description: longText,
    dueDate: dateStr,
    done: z.boolean().default(false),
  }),
  risk: z.object({
    title: title("Décris le risque"),
    description: longText,
    probability: scale,
    impact: scale,
    status: z.enum(["open", "mitigating", "occurred", "closed"]).default("open"),
    mitigation: longText,
    owner: shortText,
    reviewDate: dateStr.nullish(),
  }),
  budget: z.object({
    label: title("Le libellé est obligatoire"),
    kind: z.enum(["expense", "income"]).default("expense"),
    category: shortText,
    plannedCents: cents.default(0),
    actualCents: cents.default(0),
    settled: z.boolean().default(false),
    date: dateStr.nullish(),
  }),
  stakeholder: z.object({
    name: title("Le nom est obligatoire"),
    role: shortText,
    organization: shortText,
    contact: shortText,
    influence: scale,
    interest: scale,
    notes: longText,
  }),
  time: z.object({
    taskId: z.uuid().nullish(),
    date: dateStr,
    minutes: z.number("Durée invalide").int("Durée invalide").min(1, "Indique une durée").max(24 * 60, "24 heures au maximum par saisie"),
    note: longText,
  }),
  log: z.object({
    kind: z.enum(["decision", "issue", "change", "lesson"]).default("decision"),
    title: title("Le titre est obligatoire"),
    detail: longText,
    date: dateStr,
    closed: z.boolean().default(false),
  }),
};
export type ProjectItemKind = keyof typeof projectItemSchemas;
export const projectItemPatchSchemas = {
  milestone: patchOf(projectItemSchemas.milestone),
  risk: patchOf(projectItemSchemas.risk),
  budget: patchOf(projectItemSchemas.budget),
  stakeholder: patchOf(projectItemSchemas.stakeholder),
  time: patchOf(projectItemSchemas.time),
  log: patchOf(projectItemSchemas.log),
};

export const planningSchema = z.object({
  startDate: dateStr.nullish(),
  dueDate: dateStr.nullish(),
  milestoneId: z.uuid().nullish(),
  predecessorIds: z.array(z.uuid()).max(100).default([]),
});
export type PlanningInput = z.input<typeof planningSchema>;
export const raciRoleEnum = z.enum(["R", "A", "C", "I"]);

/* Calendrier. Les heures sont locales : le service les convertit selon le fuseau de l'utilisateur. */
const timeStr = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Heure attendue au format HH:MM");
export const eventInputSchema = z
  .object({
    title: title("Le titre est obligatoire"),
    description: longText,
    location: shortText,
    kind: z.enum(["appointment", "time_block", "deadline"]).default("appointment"),
    allDay: z.boolean().default(false),
    date: dateStr,
    /** Dernier jour, pour un événement sur la journée entière */
    endDate: dateStr.nullish(),
    startTime: timeStr.nullish(),
    /** Plus tôt que le début : l'événement se termine le lendemain */
    endTime: timeStr.nullish(),
    recurrence: z.string().max(200).nullish(),
    until: dateStr.nullish(),
    projectId: z.uuid().nullish(),
    taskId: z.uuid().nullish(),
  })
  .refine((e) => e.allDay || (e.startTime && e.endTime), { message: "Indique une heure de début et de fin" })
  .refine((e) => e.allDay || e.startTime !== e.endTime, { message: "La fin doit être après le début" })
  .refine((e) => !e.allDay || !e.endDate || e.endDate >= e.date, { message: "Le dernier jour doit être après le premier" })
  .refine((e) => !e.recurrence || !e.until || e.until >= e.date, { message: "La répétition se termine avant la première date" });
export type EventInput = z.input<typeof eventInputSchema>;

/* Objectifs et habitudes */
export const goalCreateSchema = z.object({
  title: title("Le titre est obligatoire"),
  description: longText,
  horizon: z.enum(["short", "medium", "long"]).default("medium"),
  status: z.enum(["active", "achieved", "abandoned"]).default("active"),
  dueDate: dateStr.nullish(),
  projectId: z.uuid().nullish(),
});
export type GoalCreateInput = z.input<typeof goalCreateSchema>;
export const goalUpdateSchema = patchOf(goalCreateSchema);
export type GoalUpdateInput = z.input<typeof goalUpdateSchema>;

export const goalStepCreateSchema = z.object({ title: title("Décris l'étape"), dueDate: dateStr.nullish(), done: z.boolean().default(false) });
export type GoalStepInput = z.input<typeof goalStepCreateSchema>;
export const goalStepUpdateSchema = patchOf(goalStepCreateSchema);
export type GoalStepUpdateInput = z.input<typeof goalStepUpdateSchema>;

export const habitInputSchema = z
  .object({
    name: z.string().trim().min(1, "Le nom est obligatoire").max(100),
    icon: z.string().max(40).default("circle"),
    frequency: z.enum(["daily", "weekly", "monthly"]).default("daily"),
    /** Nombre de jours visés par semaine ou par mois (toujours 1 pour une habitude quotidienne) */
    target: z.number("Objectif invalide").int("Objectif invalide").min(1, "Au moins une fois").max(31).default(1),
  })
  .refine((h) => h.frequency !== "weekly" || h.target <= 7, { message: "7 fois par semaine au maximum" })
  .transform((h) => (h.frequency === "daily" ? { ...h, target: 1 } : h));
export type HabitInput = z.input<typeof habitInputSchema>;
