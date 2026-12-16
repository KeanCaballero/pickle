# PICKLE

**Play. Compete. Improve.** A mobile-first pickleball companion for a group of friends: live side-out scoring, match history, rankings and rivalries.

## Stack

React 19 · Vite · TypeScript (strict) · Tailwind CSS v4 · React Router · Dexie (IndexedDB) · Supabase (Postgres, Auth, Edge Functions) · vite-plugin-pwa · Vitest · Playwright.

**New here? [SETUP.md](SETUP.md)** walks you through your own copy, step by step.
How it fits together: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Rating maths: [docs/RATING.md](docs/RATING.md). Backend details: [supabase/README.md](supabase/README.md).

## Playing a session

**New match** opens **Pickle Roulette**: pick who's here (up to 30), doubles or
singles, how many courts, random or balanced teams, then **Spin**. Each court
has its own **Start**. When a game ends, tap **Next match**: the people who sat
out go on, the finished players join the back of the line.

The session is shared with the group: everyone who opens **New match** sees the
same courts and the waiting line, with "You're on Court 2" or "You're #3 in
line" at the top. Players can tap **I'm here** / **I'm leaving**, and Start or
Next match on their own court. The organizer re-shuffles, adds people, hands
the organizer role to someone else, and ends the session. Changes made without
signal wait on the phone and send when it's back. The server holds players to
the same rules. While a session runs, **Home** shows a card for it: the courts
with live scores, your spot, and **Open board**.

On the scoring screen, the **speaker** button reads the score out loud after
each rally ("4, 2, 1", "Side out", "Game point", and the winners at the end)
through the phone, or a Bluetooth speaker paired to it. It's off until you turn
it on, and each phone remembers.

Every profile has a **Stats** section once a player has 5 finished games: a
PickleRank chart (game by game), win rate over the last 10 games, longest win
streak, best month, and the last 6 months in a table. Filter by group (the
chart then shows the rating within that group) or by singles/doubles, and
**Compare with** any player to see both rating lines, singles vs doubles splits,
recent head-to-head results, and your record against each other and as partners.
Profiles also highlight your most-played, closest, and most-beaten rivals.
Each group's Rankings tab lists its **Best duos**. Completed matches, rivalries,
past season champions, best duos, and earned achievements can be exported as
branded PICKLE PNG **Share cards** (portrait or square) or shared via the
browser's native share sheet.

**Achievements, Profile Auras, Flex Cards & Kudos**: Earn 11 collectible badges with rarity tiers and XP levels plus Kudos, Rivalry, Win Streak, and Season Championship milestones that unlock 12 animated **Particle FX** (`Solar Embers`, `Plasma Arcs`, `Frost Shards`, `Verdant Spores`, `Prism Nova`, `Tidal Mist`, `Court Sparks`, `Fan Favorite`, `Rivalry Clash`, `Hot Streak`, `Crown Fall`, `Void Aurora`). Open **Visual FX** on **Me** anytime to preview locked effects live or equip unlocked ones across devices (card aura color matches your equipped FX), and tap **Share card** to export a collectible Player Profile PNG. After any finished match, tap **Give kudos** to recognize players across 21 on-court skill and community tags — synced in realtime and surfaced in their **Inbox** and profile.

**Admin Console (`/admin`)**: Admins can search players, edit names/avatars, reset or unlock locked PINs, manage admin roles, inspect overview metrics, moderate groups and join codes, inspect match sync events or void accidental matches with automatic PickleRank recomputation, view audit logs, and reset the QA Sandbox.

**Turn alerts & Inbox** (Profile → Turn alerts, off by default; Activity → **Inbox**) ping your phone when you're put on a court, when you're up next, when someone in your group opens a board, and when the board is handed to you. The **Inbox** (`/inbox`) collects your unanswered game invites, live court calls, earned badges, and recent personal results with read/unread tracking and dismiss controls. Choose which alerts to receive per device, and tap **Send me a test alert** to check. On iPhone, add PICKLE to the Home Screen first. The guide at **/alerts** walks through iPhone, Android and what to check when alerts don't arrive.

Whoever starts a court scores it. A player on that court can tap **Score this
match** to score it on their own phone instead. With no signal on court, the
organizer keeps it, or taps **Enter final score** after the game. Anyone in the
group can open a live match and watch the score update.

**Tournaments** (group page → Tournaments). Anyone in the group creates one:
round robin, single elimination, or pools → bracket, doubles or singles, games
to 11 or 15 (win by 2), 4–32 teams. Players sign up as a pair, or alone and the
organizer taps **Auto-pair**. Seeds follow PickleRank (pair average) unless the
organizer moves them. Once started, keep the tournament page open on the
organizer's phone: it calls the next games to free courts (alerting the players)
and crowns the champion when every game is done. Ties in a table go to wins,
head-to-head, point difference, points scored, then a coin flip that is shown.
The organizer can fix a result (tournament only: PickleRank keeps the score as
played), withdraw a team (forfeits don't change PickleRank) and hand the
tournament over. Tournament games count for PickleRank and show 🏆 in history;
winners get a 🏆 ×N badge and a place in the group's Champions list. Players who
turn on **Tournament reminders** get an alert 30 minutes before the start.

## Recent milestones (M15–M30)

- **Rivalries & Branded Share Cards (M15):** Head-to-head comparison (together vs. against, singles vs. doubles) and local client-side PNG Share Card export.
- **Inbox, Kudos & Pro VFX Locker (M16–M27):** Realtime Inbox, 22 post-game skill & community Kudos tags, 18 prestige achievement badges, 27 studio Canvas VFX banners (including Top-10 Rankings VFX flex), and the upgraded **Courtside Announcer** with offline Web Audio SFX across Live Scoring, Roulette, and Tournaments.
- **Onboarding, Privacy & Community Progression (M28–M30):** 3-slide first-time onboarding + Quick Start checklist, Profile Visibility controls & safe JSON Data Export, **Match Replay & Momentum Timeline**, **Weekly Player Recap**, **Group Hall of Fame**, and **Monthly Challenges**.

See [docs/PRODUCTION_READINESS.md](docs/PRODUCTION_READINESS.md) for the full deployment checklist, environment variables, and verification matrix.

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
| `npm run test:build` | Checks on `dist/` (landing split, every chunk precached) — run after `build` |
| `npm run e2e` | Playwright: security headers, reduced motion, and the offline match against the live backend |
| `npm run visual` | Screenshots of the main screens (phone, tablet × dark, light) on demo data, plus axe accessibility checks |
| `npm run visual:update` | Re-record those screenshots after an intended design change |

## Install the app

PICKLE is a PWA. Open the site on your phone, then:

- **Android (Chrome):** menu ⋮ → *Install app* (or *Add to Home screen*).
- **iPhone (Safari):** Share → *Add to Home Screen*.

It opens full screen to your dashboard and works with no signal: scoring,
history and your groups' rankings are saved on the phone and sync when you're
back online. When a new version is out, a bar says *New version of PICKLE is
ready* — tap **Reload** (it never reloads by itself, and stays hidden while
you're scoring).

### Turn alerts setup (once)

Alerts use Web Push. `node scripts/make-vapid-keys.mjs` makes the key pair in
the git-ignored `vapid-keys.local`: the public key goes in `src/lib/push.ts`,
and the `VAPID_PRIVATE_JWK` JSON goes into the Supabase Edge Function secret
of the same name. The database trigger pings the `push-dispatch` function
(deployed with JWT verification off). Making new keys cuts off every device
that already turned alerts on.

## Run the E2E test

The key scenario (§20 of the master prompt) runs against the **live** Supabase
project: two throwaway players (`E2E <run> A/B`) start a group, play a singles
game offline with an undo, reload offline, reconnect, and the test checks every
event synced exactly once and the rankings moved (1016 / 984). Everything it
creates is deleted at the end, pass or fail; leftovers from a crashed run older
than an hour are swept on the next run.

1. Create `.env.e2e.local` (git-ignored) with three lines — see `.env.example`:
   the two `VITE_SUPABASE_*` values and `SUPABASE_SERVICE_ROLE_KEY` (Dashboard →
   Project Settings → API Keys). The key is only read by the test runner;
   `npm run build:e2e` fails if it ever appears in `dist/`.
2. Stop `npm run dev` — the test server uses port 5173, the origin the Edge
   Functions allow (`E2E_PORT` picks another allowed one).
3. `npx playwright install chromium` (once), then `npm run e2e`.

Without the file, the backend tests are skipped with *not run — no backend
credentials*. The E2E suite is local only; CI runs typecheck, unit tests and
the build.

## Layout

```
src/domain/   pure logic — scoring.ts (side-out engine), rating.ts, stats.ts,
              profile.ts (partners, rivals), roulette.ts (court queue)
src/db/       Dexie schema + local repositories
src/app/      routes, layout, session
src/pages/    screens (landing in pages/landing/)
src/sync/     sync engine (push/pull), overall rankings client
supabase/     migrations, Edge Functions, SQL tests
tests/unit/   Vitest suites
tests/build/  checks on the built app
tests/e2e/    Playwright (support/ = Node-side backend helper)
```

The full spec lives in `PICKLE_MASTER_PROMPT.md`.
