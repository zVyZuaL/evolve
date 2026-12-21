import { eq } from "drizzle-orm";
import { userPreferences } from "../db/schema";
import type { Database } from "../db/client";

export type Preferences = typeof userPreferences.$inferSelect;

export async function getPreferences(db: Database, userId: string): Promise<Preferences> {
  const p = await db.query.userPreferences.findFirst({ where: eq(userPreferences.userId, userId) });
  if (p) return p;
  const [row] = await db.insert(userPreferences).values({ userId }).onConflictDoNothing().returning();
  return row ?? (await db.query.userPreferences.findFirst({ where: eq(userPreferences.userId, userId) }))!;
}
