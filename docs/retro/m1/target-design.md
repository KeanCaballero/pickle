# Target design — M1 fixes and revised M2/M3 plan

## 1. What does not change

- The scoring engine's rules and its 28 tests (fixes only add validation).
- Event shape (`event_id`, `match_id`, `device_id`, `user_id`, `seq`, `type`, `data`, `created_at`, `sync_status`).
- Routes, design tokens, landing page, screen layouts.

## 2. M1 fix sequence (this session)

1. G-003 + G-004 — `accepts()` + correction validation (engine first, then `appendEvent`).
2. G-001 + G-002 — Dexie v2 (`local_pins`) and mode-specific DB name, with an upgrade test.
3. G-006 — `src/domain/stats.ts`.
4. G-005 — scoring-flow, history and empty-state UI tests.
5. G-007 + G-008 — CI, Dependabot, lint probe.
6. Re-verify scoring at 390px in the browser, commit per row, push.

## 3. Revised M2 plan — backend, auth, sync, ranks

Changes from the master prompt are marked **(new)**.

### 3.1 Auth identity **(new — needs owner approval)**
- Make `auth.users.id` equal `players.id`. The create-profile Edge Function generates the UUID, calls `auth.admin.createUser({ id, email: '<id>@pickle.invalid', password: pin, email_confirm: true })`, then inserts the player row with the same id.
- RLS can then use `auth.uid()` directly, and event `user_id` = player id = auth uid.
- **Verify first:** that `admin.createUser` accepts `id` in the installed supabase-js. Fallback: `players.auth_user_id uuid unique references auth.users`, policies written against it.

### 3.2 Database (Supabase migrations)
- Before writing: list tables in project `akigjduhvcqgvqlylcic` to confirm it is empty.
- Forward-only, timestamped files in `supabase/migrations/`; each with a rollback note. Schema and data separate (the first-admin insert is a documented one-off SQL, not a migration).
- `matches.number` **(new)** — `bigint generated always as identity`, assigned on first upload; UI shows "—" until synced (G-011).
- `match_events`: PK `event_id`; **unique `(match_id, seq)` (new)**; insert-only, no update/delete policies.
- Match summary columns (status, scores, winner, finished_at) **(new decision)**: written by the scorer under an RLS update policy (scorer only, status not yet completed). No SQL copy of the engine. Rankings are recomputed on devices from events/summary, so a wrong summary is visible and fixable.
- Migrations are shown to the owner before they are applied through the Supabase connector.

### 3.3 Sync **(expanded)**
- **Upload order:** players (own row) → matches → match_players → events. Matches and rosters use `upsert … on conflict do nothing` with client UUIDs so offline-created matches exist before their events (otherwise FKs make events look REJECTED).
- **Download (new — spec §14 only described upload):** on start and on reconnect, pull all players, matches, rosters and events changed since the last cursor into Dexie. Rankings, head-to-head and partner stats are computed on-device from everyone's matches, so download is required.
- Outcomes per event: `SUCCESS`, `DUPLICATE` (conflict on `event_id`), `REJECTED` (RLS / FK / seq clash). Rejected events stay local and are shown.
- Backoff 1s → 2s → 4s … 60s; resume on `online`.
- **Take over scoring (new detail):** RPC `take_over_scoring(match_id)` (security definer) checks the match is active and sets `scorer_id = auth.uid()`. The new scorer first downloads the match's events and continues from the server's last seq. Any unsynced events from the old scorer then fail RLS (no longer scorer) or the `(match_id, seq)` unique constraint → REJECTED, kept locally and shown.

### 3.4 Security **(from security-review)**
- Service-role key only in Edge Function secrets; `.env.local` only holds URL + publishable key.
- Join code compared in constant time; create-profile returns one generic error for every failure.
- Rely on Supabase Auth sign-in rate limiting for PIN guessing; document the limit in SETUP.md.
- Vercel headers: CSP (`default-src 'self'`; `connect-src 'self' https://akigjduhvcqgvqlylcic.supabase.co wss://akigjduhvcqgvqlylcic.supabase.co`), `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` (G-010).
- Supabase-js keeps its session in `localStorage` (SPA default). Accepted: no server of our own to set httpOnly cookies; XSS surface is small (no user HTML rendered).

### 3.5 Rest of M2 (unchanged from master prompt)
Real PIN login, PickleRank (`rating.ts`, `docs/RATING.md`), rankings page, player profiles (`/players/:id`), PWA, Playwright offline E2E, route-level code split (G-016), 430/1440px + keyboard pass (G-013).

## 4. M3 (unchanged scope)
Roulette, spectator (Realtime), head-to-head, partners, best duo, rivalries, full home dashboard, admin, docs complete.

## 5. ADR drafts (status: proposed (reconstructed) — awaiting owner confirmation)

Each decision was made on 2026-10-23 (planning) or 2026-12-05 (M1 build) and is recorded here after the fact.

| # | Decision | Why | Main alternative rejected |
|---|----------|-----|---------------------------|
| 0001 | A match is an append-only event log; state = replay through a pure engine | Undo/correction become new events; offline sync is just uploading rows; one source of truth | Mutable score row (loses history, conflicts on sync) |
| 0002 | Dexie tables mirror the Supabase tables 1:1 | Sync uploads rows without mapping; same mental model on both sides | Separate local model + mapper (more code, drift risk) |
| 0003 | Demo mode uses local SHA-256 PIN hashes in a local-only table, clearly labelled insecure | Lets M1 run with no backend; banner states the risk | Fake "always succeed" login (hides the real flow) |
| 0004 | TypeScript 7 (native compiler) | Fast typecheck; it is what `npm install typescript` resolves today | Pin TS 5.x (older, slower) — revisit if tooling breaks (G-015) |
| 0005 | Where a design skill conflicts with the master prompt, the master prompt wins | The brief is the owner's spec; skills are general advice | Following the landing-page skill's fonts/colours (would break the brand) |
