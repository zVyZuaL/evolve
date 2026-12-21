import "server-only";
import { refresh } from "next/cache";
import { ZodError } from "zod";
import { getCtx } from "@/server/session";

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

/** Exécute une action serveur : contexte utilisateur, erreurs lisibles, rafraîchissement de la page. */
export async function run<T>(fn: (ctx: Awaited<ReturnType<typeof getCtx>>) => Promise<T>): Promise<ActionResult<T>> {
  try {
    const ctx = await getCtx();
    const data = await fn(ctx);
    refresh();
    return { ok: true, data };
  } catch (e) {
    if (e instanceof ZodError) return { ok: false, error: e.issues[0]?.message ?? "Données invalides" };
    if (e instanceof Error && "digest" in e) throw e; // redirections Next.js
    return { ok: false, error: e instanceof Error ? e.message : "Erreur inattendue" };
  }
}

/** Lecture seule : mêmes garanties, sans rafraîchir la page. */
export async function read<T>(fn: (ctx: Awaited<ReturnType<typeof getCtx>>) => Promise<T>): Promise<ActionResult<T>> {
  try {
    const ctx = await getCtx();
    return { ok: true, data: await fn(ctx) };
  } catch (e) {
    if (e instanceof Error && "digest" in e) throw e;
    return { ok: false, error: e instanceof Error ? e.message : "Erreur inattendue" };
  }
}
