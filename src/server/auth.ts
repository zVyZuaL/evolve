import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { APIError } from "better-auth/api";
import { db } from "./db";
import { account, session, user, verification } from "./db/schema";
import { seedNewUser } from "./services/seed";

/** Liste d'emails autorisés à créer un compte (application personnelle). Vide = tout le monde. */
const allowedEmails = (process.env.ALLOWED_EMAILS ?? "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

import { googleEnabled } from "./auth-config";

export const auth = betterAuth({
  appName: "EVOLVE",
  database: drizzleAdapter(db, { provider: "pg", schema: { user, session, account, verification } }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    autoSignIn: true,
  },
  socialProviders: googleEnabled
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID!,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
          // Les droits Google Calendar seront demandés plus tard, au moment de la synchro.
        },
      }
    : {},
  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 jours
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  // Limitation des tentatives (désactivable pour les tests automatisés uniquement)
  rateLimit: { enabled: process.env.AUTH_RATE_LIMIT !== "off", window: 60, max: 60 },
  databaseHooks: {
    user: {
      create: {
        before: async (u) => {
          if (allowedEmails.length && !allowedEmails.includes(u.email.toLowerCase())) {
            throw new APIError("FORBIDDEN", { message: "Cette adresse n'est pas autorisée à créer un compte." });
          }
        },
        after: async (u) => {
          await seedNewUser(db, u.id);
        },
      },
    },
  },
  plugins: [nextCookies()],
});

