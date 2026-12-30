# PICKLE — Performance & Speed Pass (Track 1) Design

**Date:** 2026-12-30
**Branch:** `deploy/ui-polish-main` (or dedicated feature branch off it)
**Status:** Approved
**Track:** 1 of 2 (Performance & Speed Pass first; Track 2 is the Memorable Visual & Motion Overhaul)

---

## 1. Intent & Why

Users are currently experiencing noticeable UI sluggishness ("kinda lag") across the PICKLE app, and we are about to layer a high-craft visual/motion overhaul (Track 2) on top of the site. Adding 3D/WebGL and scroll choreography on top of existing client/data bottlenecks would compound lag and bloat the PWA precache.

This track eliminates the real root causes of perceived and actual lag across five pillars — **N+1 & quadratic queries**, **database & IndexedDB indexes**, **caching & subscription deduplication**, **lazy loading & bundle isolation**, and **optimistic UI** — establishing a fast, measurable baseline before Track 2 begins.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Eliminate nav-shell fan-out & duplicate polling:** Navigating tabs or rendering unread badges must not spawn duplicate Supabase queries, duplicate `LIVE_POLL_MS` polling loops, or unbounded sequential match-history downloads.
- **Eliminate N+1 and quadratic ($O(M \times R)$, $O(P \times M)$) work:** Fix per-row IndexedDB loops, full-table `match_players.toArray()` scans, sequential RPC waterfalls in `pull()`, and repeated linear scans in `activity.ts` and `league.ts`.
- **Add missing composite indexes (Dexie v5 + Postgres):** Speed up group-scoped match queries, status filters, and kudos feeds on both client and server.
- **Flip network-first reads to Stale-While-Revalidate (SWR):** Rankings, Player Stats, Profiles, Games, Tournaments, and Shared Roulette render cached data immediately and refresh silently in the background.
- **Add optimistic UI with clean rollback** for network-blocking mutations (Games RSVPs, Tournament organizer actions, and initial-load/handover smoothness on Shared Roulette).
- **Tighten lazy loading & bundle isolation:** Lazy-load heavy modal sheets/charts (`ParticleFxSheet`, `ShareCardSheet`, `AnnouncerSheet`, `KudosSheet`, `LineChart`) and lazy-split `LandingPage` so Track 2's 3D/motion assets never bloat app-route chunks or degrade PWA startup.

### Non-Goals
- **No visual redesign or motion overhaul** in this track (that is Track 2).
- **No framework/data-layer rewrite:** Do not introduce TanStack Query, Redux, or Web Workers; stay within React 19, Dexie `useLiveQuery`, and lightweight native TypeScript modules.
- **No breaking changes to the Supabase sync contract, RLS policies, or scoring math (`src/domain/scoring.ts`, `src/domain/rating.ts`).**

### Anti-Goals (Failure Conditions)
- Showing stale or cross-player data on shared phones (all caches and optimistic queues must remain strictly scoped by `playerId` / `groupId` and cleared or isolated on account switch).
- Breaking offline-first scoring, local demo mode (`!supabase`), or `tests/build/precache.test.ts` (every JS chunk in `dist/assets/` must remain precached, and the landing entry must not pull in app pages).
- Introducing flaky polling timers or memory leaks (uncleaned listeners/intervals) in unit tests or mobile browsers.

---

## 3. Constraints

- **Stack:** React 19, TypeScript (strict), Vite 8, Tailwind v4, React Router 7, Dexie 4 (IndexedDB), Supabase JS v2, `vite-plugin-pwa` (Workbox).
- **Dual runtime modes:** Every client optimization must work identically in **live Supabase mode** and **local demo mode** (`src/lib/env.ts` `isDemoMode`), and pass all unit tests (`fake-indexeddb`, `jsdom`).
- **Build invariants:** `npm run typecheck`, `npm test`, `npm run build`, `npm run test:build` (`precache.test.ts`, `launch-meta.test.ts`), and `npm run visual` must all pass.
- **Database migrations:** Postgres index additions must live in a new idempotent SQL migration under `supabase/migrations/` using `create index if not exists` **and be applied directly to the live Supabase project** (with post-migration index verification via Supabase MCP/CLI). Dexie schema upgrades must increment cleanly to `version(5)` with zero data loss for existing `pickle` and `pickle-live` databases.

---

## 4. Approaches Considered

| Approach | Summary | Trade-offs | Decision |
|---|---|---|---|
| **A — Client-Only Hot-Path Fix** | Deduplicate hooks, fix $O(M \times R)$ / N+1 loops, flip `overall.ts` to SWR, replace `.toArray()` with indexed queries. | Fast, zero SQL migrations; skips Postgres composite indexes, optimistic UI for Games/Tournaments, and sheet/landing lazy-splitting. | Not selected |
| **B — Full-Stack Speed Pass** | Everything in A + Dexie v5 & Postgres composite indexes + shared SWR store for Supabase hooks + optimistic UI with rollback (Games, Tournaments, Roulette) + lazy-loading heavy sheets & `LandingPage`. | Touches both client hooks and one small Supabase SQL migration (must be pushed to live Supabase), slightly broader test surface — but resolves all 5 performance pillars and prepares a clean bundle budget for Track 2. | **Selected by user** |
| **C — Heavy Infrastructure Rewrite** | Migrate to TanStack Query + move rating/league computations into a Web Worker. | Overkill for a ~30-player local-first Dexie app; adds bundle weight and fights Dexie's `useLiveQuery` reactivity model. | Dropped |

---

## 5. Detailed Design

### Pillar 1 — Eliminate N+1 Queries & Quadratic Scans

1. **Sync engine `pull()` (`src/sync/engine.ts`):**
   - Replace the per-match `for (const m of r.matches) { const local = await db.matches.get(m.id) ... }` loop with a single `db.matches.bulkGet(r.matches.map((m) => m.id))` lookup map before iterating.
   - Similarly batch any per-event lookups if present in the second half of `pull()`.
2. **Parallelize independent RPCs in `SupabaseTransport.pull()` (`src/sync/supabaseTransport.ts`):**
   - Run `pull_players`, `pull_matches`, the initial `pull_events` page (and `myGroups()`) concurrently via `Promise.all` instead of awaiting them strictly one by one.
   - Keep paginated `pull_events` continuation and chunked `match_players` `.in('match_id', ...)` running in parallel chunks where safe (e.g., `Promise.all` across chunks).
3. **Eliminate $O(M \times R)$ in `useActivity()` (`src/app/activity.ts`):**
   - Pre-index `local.roster` into a `Map<string, MatchPlayerRow[]>` grouped by `match_id` once (and pre-sort by `position`), instead of calling `local.roster.filter(...)` twice per match inside `.map()`.
   - Query only the relevant group matches and their rosters (`db.matches.where('[group_id+status]').anyOf(...)` + `db.match_players.where('match_id').anyOf(matchIds)`) instead of scanning all `match_players` and all `group_members` with `.toArray()`.
   - Memoize the derived `buildActivity(...)` output with `useMemo` so unrelated parent re-renders do not recompute activity items and achievements.
4. **Eliminate $O(P \times M)$ & array copying in `buildLeague()` (`src/app/league.ts`):**
   - Build `byMatch` by mutating arrays in place (`list.push(r)`) instead of spreading `[...(byMatch.get(r.match_id) ?? []), r]` on every row.
   - Build a `matchesByPlayer: Map<string, PlayerMatchEntry[]>` in a single pass over `completed` matches so `recordOf(pid)` is $O(M_p)$ instead of scanning all `completed` matches for every player.
   - In `useGroupLeague` and `useGroupSeasons`, fetch only `match_players` for that group's `matchIds` (`db.match_players.where('match_id').anyOf(matchIds).toArray()`) instead of `db.match_players.toArray()`.
5. **Fix `useInbox()` full-table scan (`src/app/inbox.ts`):**
   - Replace `db.match_players.toArray()` with `db.match_players.where('player_id').equals(me).toArray()` (already indexed!) or `where('match_id').anyOf(activeMatchIds)`.
6. **Fix `localPlayerGroups()` N+1 in `src/sync/overall.ts`:**
   - Replace the `for (const id of ids)` loop of `db.groups.get(id)` + `db.matches.where('group_id').equals(id).toArray()` with `db.groups.bulkGet(ids)` and a single `db.matches.where('group_id').anyOf(ids).toArray()` grouped by `group_id`.
7. **Stop `useActivity()` / nav badge from triggering unbounded history pagination (`src/app/analyticsHooks.ts`, `src/app/activity.ts`):**
   - `usePlayerGames()` currently runs a sequential `while (page.length === HISTORY_PAGE)` loop on mount, and `useActivity()` calls `usePlayerGames()` just to compute recent badges — meaning every mount of the activity/inbox hook can trigger a multi-page Supabase waterfall.
   - Share/cache `usePlayerGames` results in memory (invalidated when `completedVersion` changes) and ensure nav-shell badge checks reuse that shared subscription rather than starting fresh waterfalls on route changes.

### Pillar 2 — Indexes (Dexie v5 + Postgres Migration)

1. **Dexie v5 (`src/db/schema.ts`):**
   - Add compound indexes on `matches`:
     - `[group_id+status]` — for group completed/active match queries (`useGroupLeague`, `useGroupSeasons`, `useActivity`).
     - `[status+finished_at]` — for fast `useCompletedVersion()` (`.where('[status+finished_at]').between(['completed', Dexie.minKey], ['completed', Dexie.maxKey]).last()` + `.count()` instead of loading every completed `MatchRow` into memory via `.toArray()`!).
   - Keep all existing indexes intact so no existing query regresses.
   - No destructive upgrade migration needed (Dexie builds new indexes automatically on schema version bump).
2. **Postgres Migration (`supabase/migrations/20261230000000_perf_indexes.sql`):**
   - Add targeted, idempotent composite indexes matching actual query filters and sort orders:
     - `create index if not exists matches_group_status_finished_idx on public.matches (group_id, status, finished_at desc);`
     - `create index if not exists matches_status_finished_idx on public.matches (status, finished_at desc) where status = 'completed';`
     - `create index if not exists player_kudos_created_at_idx on public.player_kudos (created_at desc);`
     - `create index if not exists match_events_match_seq_idx on public.match_events (match_id, seq);` *(only if not already covered by a unique constraint/index — builder to verify in `initial_schema.sql` before adding).*

### Pillar 3 — Caching & Subscription Deduplication (SWR)

1. **Shared resource cache / subscription manager (`src/lib/resourceCache.ts` or similar lightweight module):**
   - Provide a small, zero-dependency, ref-counted resource store for Supabase-backed live lists (`useTournaments`, `useGames`, `useGame`, `useTournament`, `useSharedRoulette`) keyed by normalized query key (e.g., sorted `groupIds.join(',')` or entity `id`).
   - **Deduplication:** When multiple components (`FloatingPillDock` / `useUnread`, `InboxPage`, `HomePage`, `GroupPage`) subscribe to the same `groupIds` or `id`, only **one** Realtime channel, **one** polling interval, and **one** in-flight fetch runs.
   - **Stale-While-Revalidate (SWR):** Initialize subscriber state immediately from in-memory cache or `localStorage` cache (scoped/validated for the current key) before the first network response arrives, then update silently when fresh data lands. No loading skeleton flash on tab switches when cached data exists.
   - **Visibility-aware polling:** Pause `LIVE_POLL_MS` intervals when `document.visibilityState === 'hidden'` and trigger an immediate refresh on `visibilitychange` back to `'visible'`.
2. **Stale-While-Revalidate for `overall.ts` & `overallHooks.ts`:**
   - Add a fast `readCached(key)` helper (plus a small in-memory Map mirrored from `db.meta`) so `useOverall()`, `usePlayerHistory(id)`, and `usePlayerGroups(id)` render cached data immediately on mount.
   - *(Builder call settled here)* Keep `stale: false` during online background revalidation — only flip `stale: true` if the background refresh fails — so `RankingsPage` and `PlayerOverview` never flash offline/stale banners while online.
   - Deduplicate in-flight `fetchOverall` / `fetchPlayerHistory` / `fetchPlayerGroups` promises by key so simultaneous mounts share one request.
3. **Kudos realtime efficiency (`src/app/kudos.ts`):**
   - Debounce or throttle `refresh()` inside `retainKudosRealtime()` (e.g., 300–500ms) or apply the `postgres_changes` payload delta directly instead of re-fetching 500 rows on every single kudos insert/delete.
4. **Account-switch safety:**
   - *(Builder call settled here)* Scope `localStorage` caches (`tournaments`, `games`, `roulette`) by `playerId` and clear in-memory caches whenever the signed-in `playerId` changes or signs out, so shared phones never flash another player's private data.

### Pillar 4 — Lazy Loading & Bundle Isolation

1. **Lazy-load `LandingPage` (`src/app/App.tsx`):**
   - Convert `LandingPage` to `React.lazy(() => import('../pages/LandingPage').then(...))` (matching `AppShell`), while verifying `tests/build/precache.test.ts` still passes:
     - `landing entry does not contain app pages` (still true — main entry has neither app pages nor heavy landing assets).
     - `every JS chunk is precached` (still true — Workbox precaches all JS chunks).
   - This directly prepares for Track 2 so heavy 3D/motion modules live inside the landing chunk (and/or lazy sub-chunks inside `LandingPage`) rather than the root entry chunk loaded by returning PWA users opening `/home`.
2. **Lazy-load heavy modal sheets & secondary visualizers:**
   - Lazy-load `ParticleFxSheet`, `ShareCardSheet`, `AnnouncerSheet`, `KudosSheet`, and `LineChart` (or `PlayerStats` chart chunk) behind `<Suspense>` when opened or scrolled into view, so primary route chunks (`HomePage`, `ProfilePage`, `ScorePage`, `MatchDetailPage`) stay lean and parse faster on mobile.
3. **Preload on intent (optional polish left to builder):**
   - Optional chunk prefetch on pointer-down/hover for top-level nav tabs if trivial and clean.

### Pillar 5 — Optimistic UI with Rollback

1. **Games RSVP (`src/app/games.ts`):**
   - *(Builder call settled here)* Keep online optimistic RSVP state in memory (separate from the offline `pendingAnswer` queue) so `answerGame(id, a)` flips the RSVP chip on frame 1 without triggering `GameBits.tsx`'s offline *"Saved on this phone"* banner while online.
   - On success: clear the optimistic overlay and update the shared games/RSVP cache immediately.
   - On server refusal (`!r.ok`): roll back the optimistic overlay and surface `failedAnswer(id)` clearly (matching existing error UX).
   - On offline/network error: fall back to `queueAnswer(id, a)` so it waits in `pending` for `flushAnswers()` (preserving existing offline guarantee).
2. **Tournaments (`src/app/tournaments.ts`):**
   - Update `organizerSave()` to immediately apply `change(cur.state)` into the shared tournament cache (optimistic update) before awaiting `store.save(...)`.
   - On `'ok'`: commit the server version.
   - On `'offline'`, `'denied'`, or exhausted conflict retries: restore the last confirmed server snapshot into the shared cache and return the error string (preserving existing conflict-retry semantics).
3. **Shared Roulette (`src/app/sharedRoulette.ts`):**
   - `dispatch()` is already optimistic via `queueAction` + `withPending`.
   - Ensure initial mount hydrates immediately from `cachedSession(groupId)` (SWR) instead of showing a blank/loading state while `refresh()` flushes and loads.
   - Make `end()` and `handover()` optimistically update the shared cache and roll back if the store rejects them.

---

## 6. What’s Left to the Builder

- Exact internal API shape and file location of the shared SWR/dedup store (`src/lib/resourceCache.ts` vs colocated per domain) as long as unit tests can inject fake `GameStore` / `TournamentStore` / `RouletteStore` / `Remote` instances cleanly without cross-test state leakage (provide a cache reset helper for `tests/setup.ts` or test `beforeEach`).
- Exact debounce window for `kudos.ts` realtime refreshes (or direct payload patching if simpler).
- Exact `<Suspense fallback>` styling for newly lazy-loaded sheets (keep minimal, matching existing `Sheet` / `PageSkeleton` tokens).
- Verifying whether `match_events (match_id, seq)` already has a unique index in `supabase/migrations/20261204175412_initial_schema.sql` before adding a duplicate index in the new migration.

---

## 7. Verification Plan

Before marking Track 1 complete:
1. **Unit & UI tests:** `npm test` — add targeted unit tests covering:
   - Dexie v5 compound index queries & `useCompletedVersion` without full-table scan.
   - `buildLeague` / `useActivity` correctness (same outputs, no quadratic regression).
   - Shared SWR cache deduplication (two simultaneous `useTournaments` / `useGames` mounts trigger one `store.list()` call, instant cached render, clean unmount teardown, and clean cache reset on player switch).
   - Optimistic UI + rollback on error for `answerGame` and `organizerSave`.
   - `pull()` batching with `bulkGet` and parallel RPCs.
2. **Typecheck & build checks:** `npm run typecheck`, `npm run build`, `npm run test:build` (`precache.test.ts`, `launch-meta.test.ts`).
3. **Live Postgres migration verification:** Apply `supabase/migrations/20261230000000_perf_indexes.sql` directly to the live Supabase project and query `pg_indexes` to confirm every new index is active.
4. **Visual & E2E sanity:** `npm run visual` (zero unintended visual regressions).
5. **Bundle measurement:** Record before/after Vite build chunk sizes (entry chunk, `AppShell`, `LandingPage`, `HomePage`, `ProfilePage`) and verify zero console errors in Playwright/Browser QA.
