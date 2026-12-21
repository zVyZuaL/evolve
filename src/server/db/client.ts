import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "@neondatabase/serverless";
import { drizzle as drizzlePglite, type PgliteDatabase } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

export type Database = PgliteDatabase<typeof schema>;

export const MIGRATIONS_FOLDER = path.join(process.cwd(), "drizzle");

type Created = { db: Database; kind: "neon" | "pglite"; migrate: () => Promise<void> };

/**
 * - url (DATABASE_URL) : Neon en production, via le pilote serverless.
 * - sinon : PostgreSQL embarqué (PGlite), dans un dossier ou en mémoire ("memory").
 * Les deux exposent la même API Drizzle : le reste du code ne voit pas la différence.
 */
export function createDb(opts: { url?: string; dataDir?: string } = {}): Created {
  const url = opts.url ?? process.env.DATABASE_URL;
  if (url) {
    const db = drizzleNeon({ client: new Pool({ connectionString: url }), schema }) as unknown as Database;
    // En production, les migrations sont appliquées au déploiement (pnpm db:migrate).
    return { db, kind: "neon", migrate: async () => {} };
  }
  const dataDir = opts.dataDir ?? process.env.PGLITE_DIR ?? path.join(process.cwd(), ".data", "pglite");
  if (dataDir !== "memory") fs.mkdirSync(dataDir, { recursive: true });
  const client = dataDir === "memory" ? new PGlite() : new PGlite(dataDir);
  const db = drizzlePglite({ client, schema });
  return { db, kind: "pglite", migrate: () => migratePglite(db, { migrationsFolder: MIGRATIONS_FOLDER }) };
}

/** Raccourci pour les tests et scripts : base créée et migrée. */
export async function createMigratedDb(opts: { url?: string; dataDir?: string } = {}): Promise<Database> {
  const c = createDb(opts);
  await c.migrate();
  return c.db;
}
