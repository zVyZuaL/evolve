import { eq } from "drizzle-orm";
import { habits, projects, userPreferences } from "../db/schema";
import type { Database } from "../db/client";

/** Projets identifiés dans le cahier des charges, créés à la première connexion. */
export const STARTER_PROJECTS: Omit<typeof projects.$inferInsert, "userId">[] = [
  { name: "HAKI Performance", category: "entrepreneurial", priority: "high", status: "in_progress", color: "#7c6cff", description: "Développement de HAKI Performance : compétitions, sponsors, communication." },
  { name: "Master et mémoire", category: "academic", priority: "high", status: "in_progress", color: "#4c9bf0", description: "Cours, travaux universitaires et rédaction du mémoire." },
  { name: "Développement professionnel", category: "professional", priority: "medium", status: "in_progress", color: "#3fb97d", description: "Compétences, réseau et opportunités professionnelles." },
  { name: "Projets personnels", category: "personal", priority: "medium", status: "todo", color: "#e5a23b", description: "Idées et projets personnels." },
  { name: "Améliorer mon anglais", category: "personal", priority: "medium", status: "in_progress", color: "#ef5b5b", description: "Progresser à l'oral et à l'écrit." },
];

export const STARTER_HABITS = [
  { name: "Sport", icon: "dumbbell" },
  { name: "Lecture", icon: "book-open" },
  { name: "Anglais", icon: "languages" },
  { name: "Travail personnel", icon: "laptop" },
  { name: "Création de contenu", icon: "camera" },
  { name: "Développement de compétences", icon: "graduation-cap" },
];

/** Idempotent : ne fait rien si l'utilisateur a déjà des préférences (donc déjà initialisé). */
export async function seedNewUser(db: Database, userId: string) {
  const already = await db.query.userPreferences.findFirst({ where: eq(userPreferences.userId, userId) });
  if (already) return;
  await db.insert(userPreferences).values({ userId }).onConflictDoNothing();
  await db.insert(projects).values(STARTER_PROJECTS.map((p, i) => ({ ...p, userId, position: i })));
  await db.insert(habits).values(STARTER_HABITS.map((h, i) => ({ ...h, userId, position: i })));
}
