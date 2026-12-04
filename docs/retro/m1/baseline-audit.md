# Baseline audit — M1 slice

> **Method note:** self-review by the author (Claude). The ECC reviewer agents
> (`typescript-reviewer`, `security-reviewer`, `silent-failure-hunter`) were not
> available in this session, so findings come from a manual read plus the
> `security-review`, `database-migrations` and `architecture-decision-records`
> skill checklists. Treat this as weaker than an independent review.

**Date:** 2026-12-05 · **Commit audited:** `1f88599`

## Recon

| Item | Value |
| --- | --- |
| Stack | React 19.3, Vite 8.4, TypeScript 7.0.2 (native), Tailwind 4.3, React Router 7.18, Dexie 4.4, Vitest 5.1 |
| Entry | `index.html` → `src/main.tsx` → `src/app/App.tsx` |
| Source size | 36 files, 2,849 lines (incl. tests) |
| Sub-slice A | `src/domain`, `src/db`, `src/lib`, `src/app/session.tsx`, `src/app/hooks.ts` |
| Sub-slice B | `src/pages`, `src/components`, `src/app/App.tsx`, `src/app/AppLayout.tsx`, `src/index.css` |

## Snapshot

| Check | Result |
| --- | --- |
| Unit/UI tests | 45 passed / 45 (3 files) |
| Coverage | not measured (`@vitest/coverage-v8` not installed) |
| Typecheck | clean |
| Build | clean, 427 kB JS (133 kB gzip), single chunk |
| Lint | none configured |
| CI | none (`.github/` absent) |
| `npm audit` | 0 vulnerabilities |
| TODO/FIXME/HACK | 0. One stale `eslint-disable-line react-hooks/exhaustive-deps` at `src/pages/ScorePage.tsx:250` for a rule that is not installed |

## Findings (file:line)

### Correctness
1. **Local PIN hash lives on the synced row.** `src/db/schema.ts` `PlayerRow.pin_hash`; `src/db/repo.ts` `createLocalPlayer`. M2 sync of `players` would upload it.
2. **Demo and real data share one IndexedDB.** `src/db/schema.ts` `new PickleDB()` → name `pickle` regardless of mode. Adding Supabase env vars would make demo players and matches look like real pending data.
3. **No-op events are persisted.** `src/db/repo.ts` `appendEvent` writes any payload; the engine then ignores it. Seen live: `RALLY_WON` at seq 6 while paused (360px pass, match #002).
4. **Score correction is unvalidated.** `src/domain/scoring.ts` `case 'SCORE_CORRECTED'` accepts negative scores and a `server_id` not on the serving team.

### Practice
5. **Stats computed in a page.** `src/pages/HomePage.tsx` (games/wins/win rate) — spec §13 puts stats in `src/domain/`.
6. **Spec §20 UI tests missing:** full scoring flow, history, empty states (`tests/unit/ui.test.tsx` covers landing, redirects and profile validation only).
7. **No lint or CI**; stale disable comment (see snapshot).

### Security (demo scope)
8. PIN hashing is SHA-256 of `id:pin` — a 6-digit space is brute-forceable offline. Accepted for demo mode (banner says so); replaced by Supabase Auth in M2.
9. Session is a player id in `localStorage` (`src/app/session.tsx`). Demo only.
10. No security headers yet (`vercel.json` has only the SPA rewrite).

### Accessibility
11. Avatar radios are named only by their emoji (`src/pages/CreateProfilePage.tsx`, verified by probe: labels `🥒`, `🔥`, `⚡`). Screen readers announce emoji names, so impact is low.
12. 430px and 1440px layouts, keyboard-only flow and reduced motion are not yet checked in a browser.

### Spec structure
13. `/players/:id` renders the list page (`src/app/App.tsx`). Profiles are M2 scope.
14. `src/domain/events.ts`, `tests/e2e/`, `docs/ARCHITECTURE.md`, `docs/RATING.md`, `SETUP.md` absent (M2/M3 scope).
