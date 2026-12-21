import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "./auth";
import { db, dbReady } from "./db";
import { getPreferences } from "./services/preferences";
import { seedNewUser } from "./services/seed";
import type { Ctx } from "./context";

/**
 * Couche d'accès aux données : la seule porte d'entrée pour savoir qui est connecté.
 * Mise en cache le temps d'une requête.
 */
export const getSession = cache(async () => {
  // Lire les en-têtes d'abord : la page devient dynamique avant tout accès à la base.
  const h = await headers();
  await dbReady();
  return auth.api.getSession({ headers: h });
});

export const requireUser = cache(async () => {
  const s = await getSession();
  if (!s) redirect("/login");
  return s.user;
});

/** Contexte complet pour appeler les services (utilisateur + fuseau horaire). */
export const getCtx = cache(async (): Promise<Ctx & { weekStartsOn: number }> => {
  const u = await requireUser();
  await seedNewUser(db, u.id); // garde-fou si le hook de création a échoué
  const prefs = await getPreferences(db, u.id);
  return { db, userId: u.id, tz: prefs.timezone, weekStartsOn: prefs.weekStartsOn };
});
