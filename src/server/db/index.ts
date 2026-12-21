import "server-only";
import { createDb } from "./client";

const g = globalThis as unknown as { __evolve?: ReturnType<typeof createDb> & { ready?: Promise<void> } };

function instance() {
  if (!g.__evolve) {
    g.__evolve = createDb();
    g.__evolve.ready = g.__evolve.migrate();
  }
  return g.__evolve;
}

/** Instance unique de la base (créée paresseusement, partagée entre les requêtes). */
export const db = new Proxy({} as ReturnType<typeof createDb>["db"], {
  get: (_t, prop) => Reflect.get(instance().db, prop),
});

/** Attend que le schéma soit à jour (migrations PGlite en développement). */
export function dbReady(): Promise<void> {
  return instance().ready!;
}

export type { Database } from "./client";
