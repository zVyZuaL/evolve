/**
 * Applique les migrations SQL (dossier drizzle/) sur la base.
 * - DATABASE_URL défini : Neon (exécuté au déploiement par `vercel-build`).
 * - Sinon : base PGlite locale (.data/pglite).
 */
import "dotenv/config";
import { createDb, MIGRATIONS_FOLDER } from "../src/server/db/client";

async function main() {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import("@neondatabase/serverless");
    const { drizzle } = await import("drizzle-orm/neon-serverless");
    const { migrate } = await import("drizzle-orm/neon-serverless/migrator");
    const pool = new Pool({ connectionString: url });
    await migrate(drizzle({ client: pool }), { migrationsFolder: MIGRATIONS_FOLDER });
    await pool.end();
  } else {
    await createDb().migrate();
  }
  console.log("Migrations appliquées.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
