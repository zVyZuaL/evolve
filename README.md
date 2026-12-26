# EVOLVE

Ton système d'exploitation personnel : projets, tâches, objectifs, habitudes, calendrier, notes et assistant IA dans une seule interface.

## Stack

- Next.js (App Router) + TypeScript
- Tailwind CSS v4, composants maison inspirés de shadcn/ui (Radix), icônes Lucide, cmdk
- PostgreSQL (Neon en production, PGlite en local) + Drizzle ORM
- Better Auth, email + Google
- API REST `/api/v1` (Hono + Zod) partageant les services métier de l'interface
- Claude (Anthropic) avec tool use et propositions validées par l'utilisateur *(étape 7)*
- Vitest + Playwright

## Démarrer

```bash
pnpm install
cp .env.example .env.local   # puis renseigner BETTER_AUTH_SECRET
pnpm dev
```

Sans `DATABASE_URL`, une base PostgreSQL embarquée (PGlite) est créée dans `.data/` et migrée automatiquement.

## Tests

```bash
pnpm test        # services métier, API, dates, récurrences (Vitest)
pnpm test:e2e    # parcours complets dans le navigateur (Playwright)
```

## Architecture

```
src/
  app/                 pages (App Router), server actions, routes API
    api/auth/          Better Auth
    api/v1/            API REST publique (Hono)
  components/          UI (design system, layout, modules)
  server/
    db/                schéma Drizzle et connexion (Neon ou PGlite)
    services/          logique métier : seule couche qui touche la base
    api/               définition de l'API v1
    auth.ts, session.ts
  lib/                 utilitaires partagés (dates, récurrences)
drizzle/               migrations SQL versionnées
e2e/                   tests navigateur
```

Règles : l'interface, l'API et (plus tard) l'assistant IA passent tous par `server/services`. Chaque modification est historisée dans `activity_log`, les suppressions sont réversibles (`deleted_at`).

### Pilotage de projet

- `services/project-items.ts` : registres (jalons, risques, budget, parties prenantes, temps, journal). Ajouter un registre revient à ajouter une table et un schéma de validation.
- `services/project-planning.ts` : dépendances, recalage et RACI ; les calculs purs sont dans `lib/planning.ts`.
- `services/pilotage.ts` : charte, santé, portefeuille et rapport ; les règles de calcul sont dans `lib/pilotage.ts`.
- `services/events.ts` et `services/calendar.ts` : événements et contenu du calendrier. Les séries suivent le format de Google Calendar (RRULE + EXDATE) et sont dépliées à la lecture ; l'heure locale est conservée aux changements d'heure.
- `services/goals.ts` et `services/habits.ts` : objectifs, étapes et habitudes ; les séries et la régularité sont calculées dans `lib/habits.ts`.
- API : `/events`, `/goals`, `/goals/:id/steps`, `/goal-steps/:id` et `/habits`.
- API : `/projects/:id/{milestones,risks,budget-items,stakeholders,time-entries,logs,planning,report}` et `/portfolio`. Les montants sont en centimes.

## Raccourcis

| Raccourci | Action |
| --- | --- |
| `⌘K` / `Ctrl+K` | Palette de commandes |
| `G` puis `D/P/T/G/C/N/A/S` | Aller à un espace |
| `N` | Nouvelle tâche (Dashboard) |
| `[` | Replier la barre latérale |
| `?` | Liste des raccourcis |

## Avancement

1. ✅ Architecture technique
2. ✅ Design général (design system, navigation, responsive)
3. ✅ Dashboard (+ base de données, authentification, API v1)
4. ✅ Projects et Tasks (Kanban, liste, calendrier, chronologie, planification intelligente)
   - ✅ Outils de gestion de projet : cadrage et SWOT, Gantt avec dépendances, jalons et chemin critique, risques, budget, parties prenantes et RACI, temps passé, journal, rapport d'avancement, portefeuille
5. ✅ Goals et Calendar (objectifs et étapes, habitudes avec séries et régularité, vues jour/semaine/mois, créneaux réservés, événements répétés)
6. Notes
7. Assistant IA
8. Tests complets
9. Optimisation mobile
