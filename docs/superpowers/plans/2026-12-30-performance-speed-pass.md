# PICKLE — Performance & Speed Pass (Track 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eliminate client/data lag across PICKLE (N+1 & quadratic scans, Dexie v5 + live Postgres composite indexes, SWR caching & subscription deduplication, optimistic UI with rollback, and lazy-loading heavy sheets + `LandingPage`) while preserving offline-first guarantees and zero visual regressions.

**Architecture:** Keep the existing React 19 + Dexie 4 + Supabase stack without heavy external state libraries. Add a lightweight ref-counted SWR/dedup resource manager (`src/lib/resourceCache.ts`) scoped by `playerId`, optimize IndexedDB/Supabase access patterns and indexes, add in-memory optimistic overlays with rollback on network-blocking mutations, and lazy-split `LandingPage` plus heavy modal sheets/charts behind `<Suspense>`.

**Tech Stack:** React 19, TypeScript (strict), Vite 8, Tailwind v4, React Router 7, Dexie 4 (`fake-indexeddb` in tests), Supabase JS v2 + Postgres, Vitest, Playwright.

**Spec:** [2026-12-30-performance-speed-pass-design.md](file:///c:/Users/keanc/OneDrive/Desktop/PickleBall%20Website/docs/superpowers/specs/2026-12-30-performance-speed-pass-design.md)

## Global Constraints

- Dual runtime modes: every client change must work in both live Supabase mode and local demo mode (`!supabase`).
- Zero breaking changes to Supabase sync contract, RLS policies, or scoring/rating math (`src/domain/scoring.ts`, `src/domain/rating.ts`).
- `tests/build/precache.test.ts` must pass: landing entry must not contain app pages (`'Rally won by '`), and every JS chunk in `dist/assets/` must be precached in `dist/sw.js`.
- `npm run typecheck`, `npm test`, `npm run build`, `npm run test:build`, and `npm run visual` must all pass.
- Postgres index migration must use `create index if not exists`, be committed in `supabase/migrations/`, and be applied directly to the live Supabase project with `pg_indexes` verification.
- No new runtime npm dependencies.

## Review Focus

1. **Shared-phone cache isolation:** Switching `playerId` or signing out on a shared phone must clear in-memory caches and isolate `localStorage` caches by `playerId` so Player B never sees Player A's private groups/tournaments/games/roulette board (pinned in Task 5).
2. **Online optimistic RSVP must not flash offline banner:** Tapping an RSVP while online must flip UI immediately via an in-memory optimistic overlay rather than `pendingAnswer()`, so `GameBits.tsx` never flashes *"Saved on this phone"* while online; server refusal rolls back cleanly (pinned in Task 6).
3. **SWR online revalidation must not flash offline/stale copy:** `useOverall` / `usePlayerHistory` / `usePlayerGroups` must serve cached data with `stale: false` while refreshing online, only flipping `stale: true` if the background refresh fails (pinned in Task 5).
4. **Pending local match/event protection during batched `pull()`:** Switching `pull()` from per-row `db.matches.get()` to `bulkGet()` must preserve the rule that local `sync_status !== 'synced'` summaries are never overwritten while server-owned fields like `scorer_id` still update (pinned in Task 3).
5. **Lazy-loaded sheets & `LandingPage` under offline/test environments:** Lazy `<Suspense>` boundaries for `LandingPage` and modal sheets (`ShareCardSheet`, `ParticleFxSheet`, `AnnouncerSheet`, `KudosSheet`, `LineChart`) must not break unit tests, keyboard/dialog focus, or `tests/build/precache.test.ts` (pinned in Task 7).

---

### Task 1: Dexie v5 Compound Indexes & `useCompletedVersion` Fast Path

**Files:**
- Modify: `src/db/schema.ts:80-145`
- Modify: `src/app/overallHooks.ts:1-20`
- Test: `tests/unit/dexie-indexes.test.ts` (create)

**Interfaces:**
- Consumes: existing `PickleDB` schema (v1–v4) in `src/db/schema.ts`
- Produces:
  - Dexie `version(5)` with `matches` compound indexes `[group_id+status]` and `[status+finished_at]`
  - `useCompletedVersion()` in `src/app/overallHooks.ts` using indexed `.where('[status+finished_at]')` count + last key instead of `.toArray()`

- [ ] **Step 1: Write the failing test**

Create `tests/unit/dexie-indexes.test.ts`:
- Test `PickleDB` v5 opens cleanly and exposes compound indexes `[group_id+status]` and `[status+finished_at]` on `matches`.
- Test querying `db.matches.where('[group_id+status]').equals(['g1', 'completed']).toArray()` returns only completed matches in `g1`.
- Test querying `db.matches.where('[status+finished_at]').between(['completed', Dexie.minKey], ['completed', Dexie.maxKey]).last()` returns the latest completed match by `finished_at` without scanning all rows.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/dexie-indexes.test.ts`
Expected: FAIL because `[group_id+status]` and `[status+finished_at]` indexes do not exist on `PickleDB`.

- [ ] **Step 3: Add Dexie v5 indexes in `src/db/schema.ts` and optimize `useCompletedVersion` in `src/app/overallHooks.ts`**

- In `src/db/schema.ts`, add `this.version(5).stores({ matches: 'id, status, created_at, finished_at, sync_status, group_id, [group_id+status], [status+finished_at]' })`.
- In `src/app/overallHooks.ts`, update `useCompletedVersion()` to query `db.matches.where('[status+finished_at]').between(['completed', Dexie.minKey], ['completed', Dexie.maxKey])` using `.count()` and `.last()` in parallel (`Promise.all`) to compute `${count}:${last?.finished_at ?? ''}` without loading every completed `MatchRow`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/unit/dexie-indexes.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/db/schema.ts src/app/overallHooks.ts tests/unit/dexie-indexes.test.ts
git commit -m "perf(db): add Dexie v5 compound indexes and indexed completed-version query"
```

---

### Task 2: Live Postgres Composite Index Migration

**Files:**
- Create: `supabase/migrations/20261230000000_perf_indexes.sql`

**Interfaces:**
- Consumes: existing tables `public.matches` and `public.player_kudos` (`match_events (match_id, seq)` already has a unique index in `20261204175412_initial_schema.sql`)
- Produces: three live Postgres indexes:
  - `matches_group_status_finished_idx` on `public.matches (group_id, status, finished_at desc)`
  - `matches_status_finished_idx` on `public.matches (status, finished_at desc) where status = 'completed'`
  - `player_kudos_created_at_idx` on `public.player_kudos (created_at desc)`

- [ ] **Step 1: Write `supabase/migrations/20261230000000_perf_indexes.sql`**

Include idempotent `create index if not exists` statements for the three indexes above, with a brief header comment explaining the queries each serves.

- [ ] **Step 2: Apply migration directly to the live Supabase project**

Use Supabase MCP (`list_projects` → `apply_migration` with name `perf_indexes`) or Supabase CLI against the live PICKLE project.

- [ ] **Step 3: Verify indexes exist on live Postgres**

Run a read-only SQL check via Supabase MCP `execute_sql`:
```sql
select indexname, tablename, indexdef
from pg_indexes
where schemaname = 'public'
  and indexname in (
    'matches_group_status_finished_idx',
    'matches_status_finished_idx',
    'player_kudos_created_at_idx'
  )
order by indexname;
```
Expected: all 3 rows returned.

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/20261230000000_perf_indexes.sql
git commit -m "perf(sql): add composite Postgres indexes for match feeds and kudos"
```

---

### Task 3: Sync Engine `pull()` Batching & Parallel RPCs

**Files:**
- Modify: `src/sync/engine.ts:125-210`
- Modify: `src/sync/supabaseTransport.ts:95-148`
- Test: `tests/unit/sync-perf.test.ts` (create)

**Interfaces:**
- Consumes: `Transport`, `PickleDB`
- Produces:
  - `pull(db, transport)` using `db.matches.bulkGet(...)` (and `db.match_events.bulkGet(...)` if applicable) instead of per-row `.get()` loops
  - `SupabaseTransport.pull(since)` running `pull_players`, `pull_matches`, initial `pull_events` page, and `myGroups()` concurrently via `Promise.all`, plus parallelized `match_players` `.in()` chunks

- [ ] **Step 1: Write the failing test**

Create `tests/unit/sync-perf.test.ts`:
- Spy on `db.matches.get` and `db.matches.bulkGet`; pull 5 matches (including 1 local `sync_status: 'pending'` match whose `scorer_id` changed on the server) and assert:
  - `db.matches.bulkGet` is called once; `db.matches.get` is called 0 times during the match merge loop.
  - Review Focus #4: the pending match keeps its local score/summary while updating server-owned `scorer_id` and `number`.
- Test `SupabaseTransport.pull(null)` with a mock Supabase client whose `rpc('pull_players')`, `rpc('pull_matches')`, and `rpc('pull_events')` use deferred promises, asserting all three RPCs are invoked concurrently before any resolves.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/sync-perf.test.ts`
Expected: FAIL (`db.matches.get` called per match; RPCs awaited sequentially).

- [ ] **Step 3: Implement batched `bulkGet` in `src/sync/engine.ts` and parallel RPCs in `src/sync/supabaseTransport.ts`**

- In `src/sync/engine.ts` `pull()`: fetch existing local matches with `await db.matches.bulkGet(r.matches.map((m) => m.id))` into a `Map<string, MatchRow>`, then iterate using the map (and batch `bulkPut` / `bulkGet` for events in the same way while preserving exact conflict/local-pending semantics).
- In `src/sync/supabaseTransport.ts` `pull()`: launch `pull_players`, `pull_matches`, first page of `pull_events`, and `myGroups()` in parallel via `Promise.all`; fetch any additional `pull_events` pages sequentially only if `firstPage.length === PAGE`; fetch `match_players` chunks in parallel with `Promise.all`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/unit/sync-perf.test.ts tests/unit/sync*.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/sync/engine.ts src/sync/supabaseTransport.ts tests/unit/sync-perf.test.ts
git commit -m "perf(sync): batch Dexie pull lookups with bulkGet and parallelize pull RPCs"
```

---

### Task 4: Eliminate Quadratic & Full-Table Scans in `league.ts`, `activity.ts`, `inbox.ts`, and `overall.ts`

**Files:**
- Modify: `src/app/league.ts:24-188`
- Modify: `src/app/activity.ts:35-75`
- Modify: `src/app/inbox.ts:45-70`
- Modify: `src/sync/overall.ts:140-170`
- Test: `tests/unit/query-perf.test.ts` (create)

**Interfaces:**
- Consumes: Dexie v5 `[group_id+status]` index from Task 1
- Produces:
  - `buildLeague(...)` with $O(R)$ in-place roster grouping and single-pass `matchesByPlayer` map ($O(M + P)$ instead of $O(P \times M)$)
  - `useGroupLeague` & `useGroupSeasons` querying `db.match_players.where('match_id').anyOf(matchIds)` instead of `.toArray()`
  - `useActivity` using indexed `[group_id+status]` + `match_players.where('match_id').anyOf(...)` + `Map<string, MatchPlayerRow[]>` + `useMemo`
  - `useInbox` querying `db.match_players.where('player_id').equals(me)` instead of `.toArray()`
  - `localPlayerGroups` in `src/sync/overall.ts` using `db.groups.bulkGet(ids)` and `db.matches.where('group_id').anyOf(ids).toArray()`

- [ ] **Step 1: Write the failing test**

Create `tests/unit/query-perf.test.ts`:
- Spy on `db.match_players.toArray` and `db.groups.get`:
  - Render/invoke `useGroupLeague('g1')` and `useInbox()` and assert `db.match_players.toArray` is NOT called.
  - Call `overall.fetchPlayerGroups(playerId)` in demo mode across 3 groups and assert `db.groups.get` is NOT called in a loop (`bulkGet` used) and returned group ranks match `buildLeague`.
- Verify `buildLeague` produces identical ratings, changes, and `recordOf(pid)` across 50 matches and 10 players.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/query-perf.test.ts`
Expected: FAIL (`db.match_players.toArray` and `db.groups.get` are currently called).

- [ ] **Step 3: Implement indexed queries and single-pass maps**

- `src/app/league.ts`: mutate `byMatch` arrays in place (`list.push(r)`), pre-build `matchesByPlayer` map once for `recordOf`, and in `useGroupLeague` / `useGroupSeasons` load matches first via `db.matches.where('[group_id+status]').equals([groupId, 'completed']).toArray()` (preserving exact behavior for unranked members) then `db.match_players.where('match_id').anyOf(matchIds).toArray()`.
- `src/app/activity.ts`: query completed matches via `db.matches.where('[group_id+status]').anyOf(ids.map((id) => [id, 'completed'])).toArray()`, load only their `match_players` via `.where('match_id').anyOf(matchIds)` and `group_members` via `.where('group_id').anyOf(ids)`, pre-index roster by `match_id` in a `Map`, and wrap `buildActivity(...)` in `useMemo`.
- `src/app/inbox.ts`: replace `db.match_players.toArray()` with `db.match_players.where('player_id').equals(me).toArray()`.
- `src/sync/overall.ts`: refactor `localPlayerGroups()` to use `db.groups.bulkGet(ids)` and a single `db.matches.where('group_id').anyOf(ids).toArray()` + `db.match_players.where('match_id').anyOf(matchIds).toArray()`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/unit/query-perf.test.ts tests/unit/league.test.ts tests/unit/league-pages.test.tsx tests/unit/activity*.test.* tests/unit/inbox*.test.*`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/app/league.ts src/app/activity.ts src/app/inbox.ts src/sync/overall.ts tests/unit/query-perf.test.ts
git commit -m "perf(queries): eliminate quadratic loops and full-table Dexie scans"
```

---

### Task 5: Shared SWR Resource Cache, Subscription Deduplication & Visibility-Aware Polling

**Files:**
- Create: `src/lib/resourceCache.ts`
- Modify: `src/app/tournaments.ts:1-90`
- Modify: `src/app/games.ts:95-180`
- Modify: `src/app/sharedRoulette.ts:100-145`
- Modify: `src/app/kudos.ts:35-85`
- Modify: `src/sync/overall.ts:60-100`
- Modify: `src/app/overallHooks.ts:18-40`
- Modify: `src/app/analyticsHooks.ts:20-50`
- Modify: `src/app/session.tsx` (call `clearResourceCaches()` on player change/sign-out)
- Modify: `tests/setup.ts` (reset caches in `afterEach` so tests stay isolated)
- Test: `tests/unit/resource-cache.test.tsx` (create)

**Interfaces:**
- Consumes: `TournamentStore`, `GameStore`, `RouletteStore`, `overall`
- Produces:
  - `src/lib/resourceCache.ts`:
    - `createSharedResource<T>(key: string, opts: { load: () => Promise<T | 'offline'>; readInitial?: () => T | undefined; watch?: (kick: () => void) => () => void; pollMs?: number; onKick?: () => void })` with ref-counted subscribers, in-flight promise deduplication, visibility-aware polling (pauses when `document.visibilityState === 'hidden'`, refreshes on `'visible'`), `setOptimistic(updater)` / `rollback()`, and `patch(value)`
    - `clearResourceCaches(): void` (clears all in-memory caches and stops orphan listeners)
    - `scopedStorageKey(base: string, playerId: string): string`
  - SWR `overall.readCached<T>(key)` + in-flight dedup in `src/sync/overall.ts`, keeping `stale: false` during online background revalidation
  - Shared/cached `usePlayerGames` so `useActivity()` and Profile screens share one history fetch per `playerId` + `completedVersion`
  - Debounced realtime refresh (400ms) in `src/app/kudos.ts`

- [ ] **Step 1: Write the failing test**

Create `tests/unit/resource-cache.test.tsx`:
- Mount two sibling components calling `useTournaments(['g1'], fakeStore)` simultaneously; assert `fakeStore.list` is called **once** (not twice) and `fakeStore.watch` is called **once**.
- Pre-populate scoped `localStorage` cache for `playerA`; mount `useTournaments(['g1'], slowStore)` and assert cached data renders synchronously on first paint before `slowStore.list` resolves.
- Review Focus #1: switch `playerId` from `playerA` to `playerB` (`clearResourceCaches()`), mount `useTournaments(['g1'], slowStore)`, and assert `playerA`'s cached tournaments are NOT shown to `playerB`.
- Review Focus #3: pre-populate `db.meta` for `'overall'`, mount `useOverall()` while online with a deferred remote, and assert cached data renders immediately with `stale: false`, then updates silently when remote resolves (and flips `stale: true` only if remote rejects).
- Test visibility-aware polling: set `document.visibilityState` to `'hidden'`, advance timers past `LIVE_POLL_MS`, assert no poll fires; set back to `'visible'`, assert immediate refresh fires.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/resource-cache.test.tsx`
Expected: FAIL (`src/lib/resourceCache.ts` does not exist; duplicate `list`/`watch` calls).

- [ ] **Step 3: Implement `src/lib/resourceCache.ts` and wire up `tournaments.ts`, `games.ts`, `sharedRoulette.ts`, `kudos.ts`, `overall.ts`, `overallHooks.ts`, `analyticsHooks.ts`, `session.tsx`, and `tests/setup.ts`**

- Implement ref-counted shared resource store in `src/lib/resourceCache.ts` keyed by `${playerId}:${resourceKey}` (and store-instance WeakMap ID so tests passing fresh fake stores never collide with each other).
- Scope `localStorage` caches in `tournaments.ts`, `games.ts`, and `sharedRoulette.ts` by signed-in `playerId`.
- Hydrate `useTournaments`, `useTournament`, `useGames`, `useGame`, and `useSharedRoulette` immediately from cache (SWR) and deduplicate Realtime + polling subscriptions.
- Add `readCached` + in-flight dedup to `src/sync/overall.ts` and update `useCached` in `src/app/overallHooks.ts` to paint cached data with `stale: false` while revalidating online.
- Deduplicate/cache `usePlayerGames` in `src/app/analyticsHooks.ts` keyed by `playerId` + `completedVersion`.
- Debounce `refresh()` by 400ms in `src/app/kudos.ts` `retainKudosRealtime()`.
- Call `clearResourceCaches()` on player change/sign-out in `src/app/session.tsx` and in `afterEach` in `tests/setup.ts`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/unit/resource-cache.test.tsx tests/unit/tournaments*.test.* tests/unit/game*.test.* tests/unit/roulette*.test.* tests/unit/overall*.test.* tests/unit/kudos*.test.*`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/resourceCache.ts src/app/tournaments.ts src/app/games.ts src/app/sharedRoulette.ts src/app/kudos.ts src/sync/overall.ts src/app/overallHooks.ts src/app/analyticsHooks.ts src/app/session.tsx tests/setup.ts tests/unit/resource-cache.test.tsx
git commit -m "perf(cache): add shared SWR resource cache, dedup subscriptions, and visibility-aware polling"
```

---

### Task 6: Optimistic UI with Rollback for Games RSVPs, Tournaments & Shared Roulette

**Files:**
- Modify: `src/app/games.ts:55-110`
- Modify: `src/app/tournaments.ts:95-121`
- Modify: `src/app/sharedRoulette.ts:145-221`
- Test: `tests/unit/optimistic-ui.test.tsx` (create)

**Interfaces:**
- Consumes: `patch` / optimistic helpers on shared resources from Task 5
- Produces:
  - `answerGame(id, a, store)` applying an in-memory optimistic RSVP overlay immediately while online (separate from offline `pendingAnswer`), committing on success, rolling back + setting `failedAnswer(id)` on refusal, or queueing offline on `'offline'`
  - `useOptimisticAnswer(gameId)` (or extended `useWaitingAnswer(gameId)` returning `{ pending, optimistic, failed }`) so UI renders optimistic RSVP immediately without triggering offline banners
  - `organizerSave(t, change, store)` applying `change(t.state)` optimistically to the shared tournament cache and rolling back to last confirmed server state on `'offline'`, `'denied'`, or exhausted conflict retries
  - `useSharedRoulette` `end()` and `handover()` optimistically updating the shared session cache and rolling back on rejection

- [ ] **Step 1: Write the failing test**

Create `tests/unit/optimistic-ui.test.tsx`:
- Review Focus #2: with `navigator.onLine = true` and a deferred `fakeGameStore.answer`, call `answerGame(gameId, 'in', fakeGameStore)`; assert optimistic answer is `'in'` immediately while `pendingAnswer(gameId)` remains `null` (so offline banner does not show); when `answer` resolves `{ ok: false, error: 'Game is full' }`, assert optimistic answer rolls back to `null` and `failedAnswer(gameId)` equals `'Game is full'`.
- With a deferred `fakeTournamentStore.save`, call `organizerSave(t, change, fakeTournamentStore)`; assert the shared tournament cache reflects the mutated state before `save` resolves; when `save` resolves `'denied'`, assert the cache rolls back to the original tournament state and returns `'Only the organizer can change this tournament.'`.
- With a deferred `fakeRouletteStore.end`, call `end()`; assert `view` becomes `null` immediately, and if `end` resolves `false`, assert `view` restores the previous session.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/optimistic-ui.test.tsx`
Expected: FAIL (mutations currently await network before updating state).

- [ ] **Step 3: Implement optimistic overlays and rollback in `games.ts`, `tournaments.ts`, and `sharedRoulette.ts`**

- `src/app/games.ts`: maintain an in-memory `optimisticAnswers` map (cleared in `clearResourceCaches()`); set it before `await store.answer(id, a)`, clear on settle, update shared games/game cache on `{ ok: true }`, write `failed[id]` on `{ ok: false }`, and fall back to `queueAnswer(id, a)` on `'offline'`. Wire into `useGame` / `GamePage` RSVP display so the chip flips on frame 1 without showing the offline banner.
- `src/app/tournaments.ts`: snapshot `cur` before `organizerSave` loop, patch the shared tournament + list caches immediately with `change(cur.state)`, and restore snapshot on failure (`'offline'`, `'denied'`, or loop exhaustion).
- `src/app/sharedRoulette.ts`: snapshot `shared` before `end()` / `handover()`, optimistically patch shared cache, and restore snapshot if store returns `false`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/unit/optimistic-ui.test.tsx tests/unit/game-ui.test.tsx tests/unit/tournaments*.test.* tests/unit/roulette*.test.*`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/app/games.ts src/app/tournaments.ts src/app/sharedRoulette.ts tests/unit/optimistic-ui.test.tsx
git commit -m "perf(ui): add optimistic updates with rollback for games, tournaments, and roulette"
```

---

### Task 7: Lazy-Load `LandingPage` & Heavy Sheets/Charts + Full Verification

**Files:**
- Modify: `src/app/App.tsx:1-38`
- Modify: `src/components/PlayerOverview.tsx` (lazy-load `ParticleFxSheet`, `ShareCardSheet` when open)
- Modify: `src/components/PlayerStats.tsx` (lazy-load `LineChart`, `ShareCardSheet`)
- Modify: `src/components/Achievements.tsx` (lazy-load `ShareCardSheet`)
- Modify: `src/components/WeeklyRecapCard.tsx` (lazy-load `ShareCardSheet`)
- Modify: `src/pages/GroupPage.tsx` (lazy-load `ShareCardSheet`)
- Modify: `src/pages/MatchDetailPage.tsx` (lazy-load `ShareCardSheet`, `KudosSheet`)
- Modify: `src/pages/RankingsPage.tsx` (lazy-load `ShareCardSheet`)
- Modify: `src/pages/RoulettePage.tsx`, `src/pages/ScorePage.tsx`, `src/pages/TournamentPage.tsx` (lazy-load `AnnouncerSheet`)

**Interfaces:**
- Consumes: existing named exports of `LandingPage`, `ParticleFxSheet`, `ShareCardSheet`, `AnnouncerSheet`, `KudosSheet`, `LineChart`
- Produces: lazy-loaded chunks only mounted inside `<Suspense fallback={null}>` when `open` / `card !== null` (for sheets) and `<Suspense fallback={<PageSkeleton />}>` (for `LineChart`), plus `LandingPage = lazy(...)` in `src/app/App.tsx`

- [ ] **Step 1: Measure baseline production build chunk sizes**

Run: `npm run build`
Record entry chunk, `AppShell`, `LandingPage` (currently in entry), `HomePage`, `ProfilePage`, `ScorePage`, and `MatchDetailPage` gzip sizes for the before/after report.

- [ ] **Step 2: Lazy-load `LandingPage` in `src/app/App.tsx` and heavy sheets/charts across consumers**

- In `src/app/App.tsx`: convert `LandingPage` to `const LandingPage = lazy(() => import('../pages/LandingPage').then((m) => ({ default: m.LandingPage })))`.
- For modal sheets (`ShareCardSheet`, `ParticleFxSheet`, `AnnouncerSheet`, `KudosSheet`): create `React.lazy` wrappers (or a tiny `src/components/lazySheets.ts` re-exporting `LazyShareCardSheet`, `LazyParticleFxSheet`, `LazyAnnouncerSheet`, `LazyKudosSheet`, `LazyLineChart`) and only mount the lazy sheet inside `<Suspense fallback={null}>` when `open` / `Boolean(card)` is true — so closed sheets never download their chunk on initial page load!

- [ ] **Step 3: Run full verification suite**

Run in sequence:
1. `npm run typecheck` — Expected: 0 errors
2. `npm test` — Expected: all unit & UI tests pass (including `landing.test.tsx`, `kudos-fx-ui.test.tsx`, `announcer-ui.test.tsx`, `line-chart.test.tsx`)
3. `npm run build` — Expected: succeeds; record after chunk sizes (verify entry chunk shrinks significantly and `LandingPage` + heavy sheets emit as separate chunks)
4. `npm run test:build` — Expected: `precache.test.ts` and `launch-meta.test.ts` PASS (Review Focus #5)
5. `npm run visual` — Expected: all Playwright visual & axe checks PASS with zero unintended diffs

- [ ] **Step 4: Commit**

```bash
git add src/app/App.tsx src/components/lazySheets.ts src/components/PlayerOverview.tsx src/components/PlayerStats.tsx src/components/Achievements.tsx src/components/WeeklyRecapCard.tsx src/pages/GroupPage.tsx src/pages/MatchDetailPage.tsx src/pages/RankingsPage.tsx src/pages/RoulettePage.tsx src/pages/ScorePage.tsx src/pages/TournamentPage.tsx
git commit -m "perf(bundle): lazy-load LandingPage, modal sheets, and charts"
```
