import type { Database } from "./db/client";

/** Contexte passé à chaque service : qui agit, sur quelle base, dans quel fuseau. */
export type Ctx = {
  db: Database;
  userId: string;
  tz: string;
  actor?: "user" | "ai" | "system";
};

export class NotFoundError extends Error {
  constructor(what: string) {
    super(`${what} introuvable`);
    this.name = "NotFoundError";
  }
}
