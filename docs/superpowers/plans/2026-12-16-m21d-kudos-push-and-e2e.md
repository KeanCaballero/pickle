# M21D: Kudos Web Push Alerts & Live E2E Suite Implementation Plan

> **For agentic workers:** Follow `test-driven-development` and `verification-before-completion`. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Deliver Web Push notifications when a player receives post-game kudos (with a per-device opt-in/out toggle in Turn Alerts) and add an automated Playwright live-mode E2E suite covering M18–M20 features and zero-error route health.

**Architecture:** Extends the existing M7/M10 Web Push pipeline (`push_subscriptions` -> `push_events` trigger -> `push-dispatch` Edge Function -> pure `computeKudosAlerts()` in `_shared/alerts.ts`) and adds a serial live Playwright spec (`tests/e2e/m20-live-features.spec.ts`) that creates and cleans up ephemeral `E2E <runId>` players against live Supabase.

**Tech Stack:** React 19, TypeScript, Supabase Postgres + Edge Functions (Deno), Vitest, React Testing Library, Playwright.

## Global Constraints
- Backward-compatible SQL: `push_subscribe` defaults `p_kudos` to `true` so older clients calling with 9 arguments continue working.
- No `uppercase` Tailwind utility, no font size `< 12px`, no prohibited emojis in app controls, tap targets `min-h-11`.
- Never expose or commit secrets; E2E tests must delete all created players/groups in `afterAll`.

## Review Focus
- Self-kudos (`fromId === toId`) must never emit a push alert.
- Multiple kudos tags given by the same sender in one match share `tag: kudos-${matchId}-${fromId}` so the device shows one updated notification instead of spamming.
- `alert_kudos` defaults to `true` for existing `localStorage` alert prefs and existing `push_subscriptions` rows.
- Unknown `tagId` falls back cleanly to a readable label without crashing `push-dispatch`.
- Live E2E suite asserts `0` `pageerror`s, `0` `console.error`s, and `0` `"Couldn't load this screen"` across all visited routes.

---

### Task 1: Pure Kudos Alert Logic (`computeKudosAlerts`)
**Files:**
- Modify: `supabase/functions/_shared/alerts.ts`
- Test: `tests/unit/alerts.test.ts`

- [ ] **Step 1:** Add failing unit tests in `tests/unit/alerts.test.ts` for `computeKudosAlerts` (normal kudos alert, self-kudos suppressed, tag label fallback, shared collapse tag per match+sender).
- [ ] **Step 2:** Run `npx vitest run tests/unit/alerts.test.ts` and verify RED.
- [ ] **Step 3:** Add `'kudos'` to `AlertKind`, `KudosAlertState` interface, and `computeKudosAlerts()` in `supabase/functions/_shared/alerts.ts`.
- [ ] **Step 4:** Re-run `npx vitest run tests/unit/alerts.test.ts` and verify GREEN.

### Task 2: Client Alert Preference (`alert_kudos`) & UI Toggle
**Files:**
- Modify: `src/lib/push.ts`, `src/components/AlertsSettings.tsx`
- Test: `tests/unit/alerts-settings.test.tsx` (or existing push/alerts UI test)

- [ ] **Step 1:** Add failing test verifying `ALL_ALERTS.kudos === true`, stored prefs without `kudos` default to `true`, and `AlertsSettings` renders the `Kudos` toggle.
- [ ] **Step 2:** Run test and verify RED.
- [ ] **Step 3:** Add `kudos: boolean` to `AlertPrefs`, `ALL_ALERTS`, `push_subscribe` RPC params (`p_kudos`), and `TYPES` in `AlertsSettings.tsx`.
- [ ] **Step 4:** Re-run test and verify GREEN.

### Task 3: Supabase Migration & `push-dispatch` Edge Function
**Files:**
- Create: `supabase/migrations/20261216140000_m21_kudos_push.sql`
- Modify: `supabase/functions/push-dispatch/index.ts`

- [ ] **Step 1:** Write additive migration adding `alert_kudos`, extending `push_events_kind_check` with `'kudos'`, updating `push_subscribe` with `p_kudos boolean default true`, and adding `player_kudos_push` AFTER INSERT trigger.
- [ ] **Step 2:** Wire `e.kind === 'kudos'` in `supabase/functions/push-dispatch/index.ts` using `computeKudosAlerts`.
- [ ] **Step 3:** Apply migration & deploy `push-dispatch` to live Supabase project `akigjduhvcqgvqlylcic`.

### Task 4: Live E2E Suite for M18–M20 (`tests/e2e/m20-live-features.spec.ts`)
**Files:**
- Create: `tests/e2e/m20-live-features.spec.ts`

- [ ] **Step 1:** Implement serial live Playwright test verifying:
  - Zero `pageerror` / `console.error` / `"Couldn't load this screen"` across `/home`, `/me`, `/play`, `/groups`, `/rankings`, `/inbox`, `/activity`.
  - VFX sheet open + scrollable rarity tabs on `/me`.
  - Profile Flex Share Card opens on `/me` with player name and PickleRank.
  - Completed singles match -> Player A gives Kudos to Player B -> Player B receives Kudos on `/me` and `/inbox`.
  - Tournament creation -> logged-out context opens `/watch/tournament/:id` and sees read-only spectator bracket.
- [ ] **Step 2:** Run `npm run e2e` against live Supabase and verify 100% pass + 0 leftover E2E players.

### Task 5: Full Verification, Docs & PR
- [ ] Update `README.md` and `docs/ARCHITECTURE.md` briefly with Kudos push alerts and M21D E2E coverage.
- [ ] Run `npm run typecheck`, `npx vitest run --maxWorkers=2`, `npm run build`, `npm run test:build`, `npm run e2e`.
- [ ] Commit, push `feat/m21d-kudos-push-and-e2e`, and open PR against `main` (do not merge).
