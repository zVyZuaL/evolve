export const TASK_VIEW_KEYS = ["today", "week", "overdue", "upcoming", "nodate", "all", "done"] as const;
export type TaskViewKey = (typeof TASK_VIEW_KEYS)[number];
