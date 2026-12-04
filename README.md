# PICKLE

**Play. Compete. Improve.** A mobile-first pickleball companion for a group of friends: live side-out scoring, match history, rankings and rivalries.

## Stack

React 19 · Vite · TypeScript (strict) · Tailwind CSS v4 · React Router · Dexie (IndexedDB) · Vitest. Supabase backend arrives in Milestone 2.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
```

Without `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` (see `.env.example`) the app runs in **local demo mode**: data stays in this browser and PIN login is not secure.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm test` | Unit + UI tests (Vitest) |
| `npm run typecheck` | TypeScript, no emit |
| `npm run build` | Typecheck + production build |

## Layout

```
src/domain/   pure logic — scoring.ts (side-out engine), types.ts
src/db/       Dexie schema + local repositories
src/app/      routes, layout, session
src/pages/    screens (landing in pages/landing/)
tests/unit/   Vitest suites
```

The full spec lives in `PICKLE_MASTER_PROMPT.md`.
