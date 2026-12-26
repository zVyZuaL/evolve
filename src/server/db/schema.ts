/**
 * Schéma de données EVOLVE.
 *
 * Principes :
 * - Chaque ligne appartient à un utilisateur (user_id) : tout est cloisonné.
 * - Suppression « douce » (deleted_at) pour pouvoir restaurer.
 * - Les relations projet ↔ tâche ↔ objectif ↔ événement ↔ note passent par des clés étrangères
 *   nullables : un élément peut exister seul ou être rattaché.
 * - Les événements portent déjà les champs nécessaires à la synchro Google Calendar.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

/* ------------------------------------------------------------------ */
/* Authentification (tables gérées par Better Auth)                    */
/* ------------------------------------------------------------------ */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  ...timestamps,
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    ...timestamps,
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  ...timestamps,
});

/* ------------------------------------------------------------------ */
/* Énumérations métier                                                 */
/* ------------------------------------------------------------------ */

export const projectCategory = pgEnum("project_category", [
  "professional",
  "entrepreneurial",
  "associative",
  "academic",
  "personal",
]);
export const priority = pgEnum("priority", ["low", "medium", "high", "urgent"]);
export const projectStatus = pgEnum("project_status", ["todo", "in_progress", "paused", "done"]);
export const taskStatus = pgEnum("task_status", ["todo", "in_progress", "done", "cancelled"]);
export const goalHorizon = pgEnum("goal_horizon", ["short", "medium", "long"]);
export const goalStatus = pgEnum("goal_status", ["active", "achieved", "abandoned"]);
export const habitFrequency = pgEnum("habit_frequency", ["daily", "weekly", "monthly"]);
export const eventKind = pgEnum("event_kind", ["appointment", "deadline", "time_block"]);
export const eventSource = pgEnum("event_source", ["local", "google"]);
export const noteKind = pgEnum("note_kind", [
  "quick",
  "idea",
  "note",
  "reflection",
  "info",
  "resource",
  "link",
  "meeting",
  "concept",
]);
export const riskStatus = pgEnum("risk_status", ["open", "mitigating", "occurred", "closed"]);
export const budgetKind = pgEnum("budget_kind", ["expense", "income"]);
export const raciRole = pgEnum("raci_role", ["R", "A", "C", "I"]);
export const logKind = pgEnum("project_log_kind", ["decision", "issue", "change", "lesson"]);
export const actor = pgEnum("actor", ["user", "ai", "system"]);
export const proposalStatus = pgEnum("proposal_status", ["pending", "accepted", "rejected"]);

/* ------------------------------------------------------------------ */
/* Préférences                                                         */
/* ------------------------------------------------------------------ */

export const userPreferences = pgTable("user_preferences", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  timezone: text("timezone").notNull().default("Europe/Brussels"),
  weekStartsOn: integer("week_starts_on").notNull().default(1),
  /** Temps de travail disponible par jour, utilisé par la planification */
  dailyCapacityMinutes: integer("daily_capacity_minutes").notNull().default(360),
  workDayStart: text("work_day_start").notNull().default("09:00"),
  workDayEnd: text("work_day_end").notNull().default("18:00"),
  theme: text("theme").notNull().default("dark"),
  settings: jsonb("settings").$type<Record<string, unknown>>().notNull().default({}),
  ...timestamps,
});

/* ------------------------------------------------------------------ */
/* Projets                                                             */
/* ------------------------------------------------------------------ */

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    category: projectCategory("category").notNull().default("personal"),
    objective: text("objective"),
    startDate: date("start_date"),
    dueDate: date("due_date"),
    priority: priority("priority").notNull().default("medium"),
    status: projectStatus("status").notNull().default("todo"),
    color: text("color"),
    position: integer("position").notNull().default(0),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("projects_user_idx").on(t.userId, t.status)],
);

/* ------------------------------------------------------------------ */
/* Objectifs                                                           */
/* ------------------------------------------------------------------ */

export const goals = pgTable(
  "goals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    description: text("description"),
    horizon: goalHorizon("horizon").notNull().default("medium"),
    status: goalStatus("status").notNull().default("active"),
    dueDate: date("due_date"),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("goals_user_idx").on(t.userId, t.status)],
);

export const goalSteps = pgTable(
  "goal_steps",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    goalId: uuid("goal_id")
      .notNull()
      .references(() => goals.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    done: boolean("done").notNull().default(false),
    dueDate: date("due_date"),
    position: integer("position").notNull().default(0),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("goal_steps_goal_idx").on(t.goalId)],
);

/* ------------------------------------------------------------------ */
/* Pilotage de projet                                                  */
/* ------------------------------------------------------------------ */

/** Colonnes communes à tous les registres d'un projet (jalons, risques, budget…). */
const projectItem = {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  ...timestamps,
};

/** Charte de projet et analyse SWOT (une par projet). */
export const projectCharters = pgTable("project_charters", {
  projectId: uuid("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade" }),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  context: text("context"),
  scopeIn: text("scope_in"),
  scopeOut: text("scope_out"),
  deliverables: text("deliverables"),
  successCriteria: text("success_criteria"),
  constraints: text("constraints"),
  strengths: text("strengths"),
  weaknesses: text("weaknesses"),
  opportunities: text("opportunities"),
  threats: text("threats"),
  /** Enveloppe budgétaire, en centimes */
  budgetCents: integer("budget_cents"),
  ...timestamps,
});

export const milestones = pgTable(
  "milestones",
  {
    ...projectItem,
    title: text("title").notNull(),
    description: text("description"),
    dueDate: date("due_date").notNull(),
    done: boolean("done").notNull().default(false),
  },
  (t) => [index("milestones_project_idx").on(t.projectId)],
);

export const projectRisks = pgTable(
  "project_risks",
  {
    ...projectItem,
    title: text("title").notNull(),
    description: text("description"),
    /** De 1 (très faible) à 5 (très forte) ; criticité = probabilité × impact */
    probability: integer("probability").notNull().default(3),
    impact: integer("impact").notNull().default(3),
    status: riskStatus("status").notNull().default("open"),
    mitigation: text("mitigation"),
    owner: text("owner"),
    reviewDate: date("review_date"),
  },
  (t) => [index("project_risks_project_idx").on(t.projectId)],
);

/** Lignes de budget. Les montants sont en centimes d'euro. */
export const budgetItems = pgTable(
  "budget_items",
  {
    ...projectItem,
    label: text("label").notNull(),
    kind: budgetKind("kind").notNull().default("expense"),
    category: text("category"),
    plannedCents: integer("planned_cents").notNull().default(0),
    actualCents: integer("actual_cents").notNull().default(0),
    /** Ligne soldée : le réel est définitif et remplace le prévu */
    settled: boolean("settled").notNull().default(false),
    date: date("date"),
  },
  (t) => [index("budget_items_project_idx").on(t.projectId)],
);

export const stakeholders = pgTable(
  "stakeholders",
  {
    ...projectItem,
    name: text("name").notNull(),
    role: text("role"),
    organization: text("organization"),
    contact: text("contact"),
    /** De 1 (faible) à 5 (fort) */
    influence: integer("influence").notNull().default(3),
    interest: integer("interest").notNull().default(3),
    notes: text("notes"),
  },
  (t) => [index("stakeholders_project_idx").on(t.projectId)],
);

/** Journal de projet : décisions, problèmes, changements et leçons apprises. */
export const projectLogs = pgTable(
  "project_logs",
  {
    ...projectItem,
    kind: logKind("kind").notNull().default("decision"),
    title: text("title").notNull(),
    detail: text("detail"),
    date: date("date").notNull(),
    /** Problème résolu ou changement traité */
    closed: boolean("closed").notNull().default(false),
  },
  (t) => [index("project_logs_project_idx").on(t.projectId)],
);

/* ------------------------------------------------------------------ */
/* Tâches                                                              */
/* ------------------------------------------------------------------ */

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    goalId: uuid("goal_id").references(() => goals.id, { onDelete: "set null" }),
    milestoneId: uuid("milestone_id").references(() => milestones.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    description: text("description"),
    category: text("category"),
    priority: priority("priority").notNull().default("medium"),
    status: taskStatus("status").notNull().default("todo"),
    /** Début prévu dans le planning du projet (Gantt) */
    startDate: date("start_date"),
    /** Date limite */
    dueDate: date("due_date"),
    /** Jour où la tâche est planifiée (peut différer de l'échéance) */
    scheduledDate: date("scheduled_date"),
    /** Jour où la tâche fait partie des 3 priorités, et son rang (1 à 3) */
    focusDate: date("focus_date"),
    focusRank: integer("focus_rank"),
    estimateMinutes: integer("estimate_minutes"),
    /** Règle de répétition au format RFC 5545 (RRULE), ex. FREQ=WEEKLY;BYDAY=MO */
    recurrence: text("recurrence"),
    /** Tâche « modèle » d'où provient cette occurrence */
    recurrenceParentId: uuid("recurrence_parent_id"),
    position: integer("position").notNull().default(0),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("tasks_user_status_idx").on(t.userId, t.status),
    index("tasks_user_due_idx").on(t.userId, t.dueDate),
    index("tasks_project_idx").on(t.projectId),
  ],
);

/** Dépendances « fin à début » : le successeur commence après la fin du prédécesseur. */
export const taskDependencies = pgTable(
  "task_dependencies",
  {
    predecessorId: uuid("predecessor_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    successorId: uuid("successor_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.predecessorId, t.successorId] }), index("task_dependencies_successor_idx").on(t.successorId)],
);

/** Matrice RACI : rôle de chaque partie prenante sur chaque tâche. */
export const raciAssignments = pgTable(
  "raci_assignments",
  {
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    stakeholderId: uuid("stakeholder_id")
      .notNull()
      .references(() => stakeholders.id, { onDelete: "cascade" }),
    role: raciRole("role").notNull(),
  },
  (t) => [primaryKey({ columns: [t.taskId, t.stakeholderId] })],
);

export const timeEntries = pgTable(
  "time_entries",
  {
    ...projectItem,
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
    date: date("date").notNull(),
    minutes: integer("minutes").notNull(),
    note: text("note"),
  },
  (t) => [index("time_entries_project_idx").on(t.projectId)],
);

/* ------------------------------------------------------------------ */
/* Habitudes                                                           */
/* ------------------------------------------------------------------ */

export const habits = pgTable(
  "habits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    goalId: uuid("goal_id").references(() => goals.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    icon: text("icon").notNull().default("circle"),
    color: text("color"),
    frequency: habitFrequency("frequency").notNull().default("daily"),
    /** Nombre de réalisations visé par période */
    target: integer("target").notNull().default(1),
    position: integer("position").notNull().default(0),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("habits_user_idx").on(t.userId)],
);

export const habitLogs = pgTable(
  "habit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    habitId: uuid("habit_id")
      .notNull()
      .references(() => habits.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("habit_logs_habit_date_uq").on(t.habitId, t.date)],
);

/* ------------------------------------------------------------------ */
/* Calendrier                                                          */
/* ------------------------------------------------------------------ */

export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    description: text("description"),
    location: text("location"),
    kind: eventKind("kind").notNull().default("appointment"),
    startAt: timestamp("start_at", { withTimezone: true }).notNull(),
    endAt: timestamp("end_at", { withTimezone: true }).notNull(),
    allDay: boolean("all_day").notNull().default(false),
    recurrence: text("recurrence"),
    /* Synchronisation externe (Google Calendar) */
    source: eventSource("source").notNull().default("local"),
    externalId: text("external_id"),
    externalCalendarId: text("external_calendar_id"),
    externalEtag: text("external_etag"),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("events_user_start_idx").on(t.userId, t.startAt),
    uniqueIndex("events_external_uq")
      .on(t.userId, t.source, t.externalId)
      .where(sql`${t.externalId} is not null`),
  ],
);

/* ------------------------------------------------------------------ */
/* Notes & connaissances                                               */
/* ------------------------------------------------------------------ */

export const notes = pgTable(
  "notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    goalId: uuid("goal_id").references(() => goals.id, { onDelete: "set null" }),
    title: text("title"),
    content: text("content").notNull().default(""),
    kind: noteKind("kind").notNull().default("note"),
    url: text("url"),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    pinned: boolean("pinned").notNull().default(false),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("notes_user_kind_idx").on(t.userId, t.kind),
    index("notes_search_idx").using(
      "gin",
      sql`to_tsvector('simple', coalesce(${t.title}, '') || ' ' || ${t.content})`,
    ),
  ],
);

/* ------------------------------------------------------------------ */
/* Historique, IA, intégrations                                        */
/* ------------------------------------------------------------------ */

export const activityLog = pgTable(
  "activity_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    action: text("action").notNull(),
    changes: jsonb("changes").$type<Record<string, unknown>>(),
    actor: actor("actor").notNull().default("user"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("activity_entity_idx").on(t.userId, t.entityType, t.entityId)],
);

/** Propositions de l'assistant IA : rien n'est appliqué sans validation. */
export const aiProposals = pgTable(
  "ai_proposals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    summary: text("summary"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    status: proposalStatus("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (t) => [index("ai_proposals_user_status_idx").on(t.userId, t.status)],
);

export const integrations = pgTable(
  "integrations",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    config: jsonb("config").$type<Record<string, unknown>>().notNull().default({}),
    /** Jeton de synchronisation incrémentale (ex. Google syncToken) */
    syncCursor: text("sync_cursor"),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    enabled: boolean("enabled").notNull().default(true),
    ...timestamps,
  },
  (t) => [primaryKey({ columns: [t.userId, t.provider] })],
);
