import { activityLog } from "../db/schema";
import type { Ctx } from "../context";

export type EntityType = "project" | "task" | "goal" | "habit" | "event" | "note";

/** Historique des modifications : chaque mutation d'un service passe par ici. */
export async function logActivity(
  ctx: Ctx,
  entityType: EntityType,
  entityId: string,
  action: "create" | "update" | "delete" | "restore" | "complete" | "reopen",
  changes?: Record<string, unknown>,
) {
  await ctx.db.insert(activityLog).values({
    userId: ctx.userId,
    entityType,
    entityId,
    action,
    changes: changes ?? null,
    actor: ctx.actor ?? "user",
  });
}
