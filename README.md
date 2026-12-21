# EVOLVE

Ton système d'exploitation personnel : projets, tâches, objectifs, habitudes, calendrier, notes et assistant IA dans une seule interface.

## Stack

- Next.js (App Router) + TypeScript
- Tailwind CSS v4, composants maison inspirés de shadcn/ui (Radix), icônes Lucide, cmdk
- PostgreSQL (Neon) + Drizzle ORM *(étape 3)*
- Better Auth, email + Google *(étape 3)*
- API REST `/api/v1` (Hono + Zod) partageant les services métier de l'interface
- Claude (Anthropic) avec tool use et propositions validées par l'utilisateur *(étape 7)*
- Vitest + Playwright

## Démarrer

```bash
pnpm install
pnpm dev
```

## Raccourcis

| Raccourci | Action |
| --- | --- |
| `⌘K` / `Ctrl+K` | Palette de commandes |
| `G` puis `D/P/T/G/C/N/A/S` | Aller à un espace |
| `[` | Replier la barre latérale |
| `?` | Liste des raccourcis |

## Avancement

1. ✅ Architecture technique
2. ✅ Design général (design system, navigation, responsive)
3. ⏳ Dashboard (+ base de données et authentification)
4. Projects et Tasks
5. Goals et Calendar
6. Notes
7. Assistant IA
8. Tests complets
9. Optimisation mobile
