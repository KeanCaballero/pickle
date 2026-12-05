# Finish M2: installable app, offline E2E, headers, split — design

**Date:** 2026-12-05 · **Status:** draft for Kean's review
**Milestone:** M2 (master prompt §23). *Green when:* the offline E2E
scenario passes against the configured backend.

## Why

M2's features (backend, PIN sign-in, sync, PickleRank, groups, profiles)
are live, but the milestone isn't green: there is no PWA and the key offline
scenario has never run end to end. Players score on courts with bad signal,
so "works offline, survives a reload, syncs once" has to be proven in a real
browser, not only in unit tests. Three items left over from M1 ride along:
security headers (G-010), landing/app code split (G-016) and the browser
checks at 430px, keyboard-only and reduced motion (G-013).

## Goals

1. **Installable PWA** (§14): manifest, local icons, a service worker that
   caches the app shell and static files, offline navigation fallback.
   App data stays in Dexie; the service worker never caches Supabase calls.
2. **Offline E2E** (§20), one Playwright test against the live project:
   online → set up a match → offline → play the whole game incl. one undo →
   finish → reload offline → match and result still there → online → events
   sync once (no duplicates) → server matches local → rankings update.
3. **Security headers** on Vercel: CSP, frame, referrer, content-type,
   permissions.
4. **Code split:** the landing page loads without the app's code; app pages
   load as their own chunks (and are precached, so offline still works).
5. **Browser checks** at 430px, keyboard-only and reduced motion, with
   anything broken fixed.

## Non-goals

- Running the E2E in GitHub CI (it needs the service-role key). CI keeps
  typecheck + unit tests + build.
- Push notifications, background sync API, offline caching of Supabase
  responses (Dexie already holds app data).
- A separate Supabase test project or local Supabase.
- M3 work (roulette, spectator, admin).

## Anti-goals

- The service-role key anywhere but `.env.e2e.local` on Kean's machine
  and the Edge Function secrets: never a `VITE_` variable, never in `src/`,
  never committed.
- A service worker update that reloads the page mid-match.
- E2E data left on the live board after a run, pass or fail.
- A CSP that breaks sign-in, sync or fonts in production.

## Decisions (Kean's)

- **E2E runs against the live project and deletes its own data every run**
  (Kean: "just delete it each run").
- **Cleanup approach A:** the test cleans up with the service-role key from
  a git-ignored `.env.e2e.local` (no `VITE_` prefix). The test runs locally
  only. Accepted cost: the key lives in a file on Kean's machine, and two
  `E2E …` players show on the overall board for about a minute per run.

## Approaches considered (cleanup)

- **A. Test cleans up with the service-role key** — chosen. Automatic,
  nothing new on the server.
- **B. Cleanup Edge Function behind its own secret** — rejected: a delete
  endpoint on the live server only for testing.
- **C. Manual cleanup through the connector** — rejected: not automatic;
  unattended runs leave test players behind.

PWA tooling: `vite-plugin-pwa` (named in the master prompt). Only sensible
choice with Vite; no alternatives worth listing.

## How it works

### PWA

- `vite-plugin-pwa`, `generateSW`, `registerType: 'prompt'`.
  **My call:** prompt, not auto-update — when a new version is ready the app
  shows a small "New version — Reload" bar and never reloads by itself, so a
  match in progress can't be interrupted. On the score screen the bar waits
  until the match is finished or left.
- Precache: all built JS/CSS/HTML, fonts, icons. `navigateFallback:
  '/index.html'`, with `navigateFallbackDenylist` for nothing app-side (all
  routes are client routes). No runtime caching for the Supabase origin.
- Manifest: name "PICKLE", short_name "PICKLE", `display: standalone`,
  `start_url: '/home'`, `scope: '/'`, theme/background `#111311`.
  Icons: 192, 512 and a 512 maskable PNG, made once from `favicon.svg` and
  committed under `public/` (plus `apple-touch-icon` 180). **My call:**
  `start_url` `/home` — an installed app opens to the dashboard; signed-out
  users are already redirected to `/profiles`.
- `index.html` gets `<link rel="apple-touch-icon">` and the manifest link
  (the plugin injects it).
- Dev server: service worker off (`devOptions.enabled: false`) so dev
  reloads stay plain.

### Code split

- `LandingPage` stays eager (it's `/`, first paint for new visitors).
- **My call:** everything behind sign-in plus the profile/login pages
  become `React.lazy` imports with one `Suspense` fallback (blank court
  background, no spinner flash). Landing visitors no longer download Dexie
  UI pages, scoring, rankings.
- All chunks are precached by the service worker, so lazy routes work
  offline after the first visit.
- Target: the landing entry chunk is clearly smaller than today's single
  chunk, and the >500 kB build warning is gone.

### Security headers (`vercel.json`)

Applied to all routes:

- `Content-Security-Policy`:
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
  font-src 'self'; img-src 'self' data: blob:; connect-src 'self'
  https://akigjduhvcqgvqlylcic.supabase.co
  wss://akigjduhvcqgvqlylcic.supabase.co; worker-src 'self';
  manifest-src 'self'; frame-ancestors 'none'; base-uri 'self';
  form-action 'self'; object-src 'none'`
  (`'unsafe-inline'` for styles only — Tailwind/React style attributes;
  no inline scripts. wss kept so a later realtime feature doesn't break.)
- `X-Content-Type-Options: nosniff`, `Referrer-Policy:
  strict-origin-when-cross-origin`, `X-Frame-Options: DENY`,
  `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- `sw.js` gets `Cache-Control: no-cache` so updates are seen.
- Verified by a Playwright check against `vite preview` with the same
  headers (preview config mirrors them) — no CSP violations in the console
  on landing, sign-in, scoring and rankings.

### Offline E2E

- Playwright (Chromium only, phone viewport 390×844), in `tests/e2e/`,
  script `npm run e2e`. Runs against `vite build --mode e2e && vite
  preview` in live mode. **My call:** one file, `.env.e2e.local`, holds
  `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (same values as
  `.env.development.local`) and `SUPABASE_SERVICE_ROLE_KEY`. Vite only
  bundles `VITE_` variables, so the service key never reaches the build;
  a build-time check fails the e2e build if any bundled file contains the
  key's value.
- The Playwright helper (Node side) reads `SUPABASE_SERVICE_ROLE_KEY`.
  If any of the three is missing, the test is skipped with "not run — no
  backend credentials" (§20).
- Setup (through the app UI, as a player would): create two profiles named
  `E2E <runId> A` / `B`, PINs generated per run, A starts a group, B joins
  with the code (second browser context), A sets up a singles match A vs B.
  **My call:** singles, so the full game stays short; doubles is covered by
  unit tests.
- Offline: `context.setOffline(true)`; play to 11 including one undo;
  finish; reload; assert match, score and winner shown; status pill says
  offline / saved on this device.
- Online: `setOffline(false)`; wait for "ALL SYNCED".
  Then, via the service-role client (Node side): exactly the expected event
  count for that match (no duplicates), server match status/score/winner
  equal local, and after recompute the overall board ranks the winner above
  the loser (1016 / 984).
- Cleanup in `afterAll` (runs on failure too), by the run's player ids:
  match_rating_changes, match_events, match_players, matches, group,
  auth users (cascades to players, player_ratings, group_ratings and
  members). No recompute is needed: the E2E players only played each
  other, so nobody else's rating moved. Then assert no `E2E <runId>`
  player remains. A safety sweep also removes any `E2E ` players older
  than one hour left by a crashed run.
- Secrets typed by the test are generated test values for this app's own
  test accounts.

### Browser checks (G-013)

Manual pass with the browser pane on the preview build, findings fixed
with tests where testable: 430px width on every screen; keyboard-only
through sign-in → new match → score → finish (visible focus, no traps,
sheets close on Escape); `prefers-reduced-motion` stops non-essential
animation. Results recorded in the plan ledger.

## Constraints

- Stack as is: React 19, Vite 8, TS7, Tailwind v4, Dexie 4, Vitest.
  New dev deps: `vite-plugin-pwa`, `@playwright/test` (pinned).
- Unit suite stays green; `npm run build` passes with no chunk warning.
- `.env.e2e.local` matches the existing `*.local` ignore rule; add
  `.env.example` lines documenting it (empty value).
- Kean pastes the service-role key himself.
- Docs: README gets "Install the app" and "Run the E2E test";
  `docs/ARCHITECTURE.md` offline + sync section (§ docs list).

## Left to the builder

- Exact icon generation method (one-off script, output committed).
- Update-bar component placement/styling within the existing design system.
- Playwright selectors (roles/labels first).
- How the preview server mirrors `vercel.json` headers.
