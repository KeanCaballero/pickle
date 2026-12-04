# PICKLE — MASTER BUILD PROMPT

You are my senior full-stack engineer, product designer and QA engineer.
Build PICKLE: a polished, mobile-first pickleball companion for my friend group.

This is an execution task. Inspect the folder, build, run checks, fix what
breaks, and report honestly. Work milestone by milestone (section 14). Each
milestone ends **green**: build passes, its tests pass, and its features work
in the browser. Finish a milestone green before starting the next.

A feature is "done" only when you have seen it work. Report anything you could
not verify as unverified.

---

## 1. Product

**Name:** PICKLE
**Tagline:** PLAY. COMPETE. IMPROVE.

A social pickleball app for a group of about 15–25 friends (design for 30),
mostly beginners. They organize games, keep score live, climb a leaderboard,
and build rivalries. It is also a portfolio piece, so code quality and visual
design matter.

**Core journey:**

LANDING → GET STARTED → SELECT PROFILE → ENTER PIN → HOME → ROULETTE →
TEAMS → START MATCH → LIVE SCORING → FINISH → HISTORY → PICKLERANK →
HEAD-TO-HEAD / PARTNERS → PLAYER PROFILE

**One rule drives everything:** a completed match is the single source of
truth. Every stat (rank, wins, streaks, head-to-head, partner stats, rivalries)
is derived from completed matches.

**In scope:** landing page, profiles, PIN login, roulette, live scoring,
live spectator view, match history, PickleRank, head-to-head, partner stats,
rivalries, offline-first + sync, simple admin, installable PWA.

**Out of scope** (keep the app focused on the list above): training tracking,
email/password or OAuth login UI, payments, tournaments, messaging, scheduling
future matches, photo uploads, AI features.

---

## 2. Tech stack

- **Frontend:** React, Vite, TypeScript (strict), Tailwind CSS, React Router, Lucide React
- **Backend:** Supabase (Postgres, Auth, RLS, Realtime, Edge Functions)
- **Offline:** Dexie (IndexedDB), vite-plugin-pwa
- **Tests:** Vitest, React Testing Library, Playwright
- **Deploy target:** Vercel project `pickle-hq` → https://pickle-hq.vercel.app (prepare only; I deploy)

Stick to this stack. Add a library only when it solves a concrete problem the
stack cannot. Keep animation to CSS for now, structured so GSAP or Framer
Motion can be added later.

---

## 3. Visual identity

Feel: sporty, fresh, social, confident, competitive, premium.

Colors: deep charcoal/near-black, pickle green, light lime, warm off-white,
neutral gray, small orange/red accents.

Bold modern sans-serif, strong hierarchy, deliberate spacing, interesting
compositions. Aim for a premium consumer sports app; steer clear of generic
SaaS templates, heavy gradients, glassmorphism, neon, and cards-everywhere
layouts.

Build one design system (tokens for color, type, spacing, buttons, surfaces,
focus states) and use it from the landing page through the live score screen.

---

## 4. Public landing page — `/`

Public, no login. Must look designed, not templated. One scrolling page:

1. **Navbar** — PICKLE · HOW IT WORKS · FEATURES · **GET STARTED** (→ `/profiles`). Compact, sticky; clean mobile menu.
2. **Hero** — the strongest section. "PLAY. / COMPETE. / IMPROVE." Copy: *A social pickleball companion for your games, rankings, rivalries, and friends.* Buttons: GET STARTED, SEE HOW IT WORKS. Original composition from CSS/SVG: oversized PICKLE type, ball, paddle, court lines, a floating live-score card, a PickleRank preview. Looks great fully static. Local assets only.
3. **Product loop** — "EVERY GAME COUNTS." ROULETTE → TEAMS → LIVE SCORE → RESULT → PICKLERANK → RIVALRY, shown as mini UI previews.
4. **Live scoring** — "LIVE SCORING." Match #024, KEAN + ALEX **11** vs MARK + JAY **9**, server KEAN, GAME COMPLETE. Score dominates.
5. **PickleRank** — "CLIMB THE RANKS." KEAN 1128, ALEX 1084, JAY 1041, MARK 996, with W/L and recent form.
6. **Rivalry & partners** — "EVERY GAME CREATES A STORY." KEAN VS ALEX, 12 matches, 7–5. Plus a "best duo" card.
7. **Live spectator** — "WATCH FROM THE SIDELINE." A phone showing a live-updating score.
8. **Offline** — "PLAY WITHOUT WORRY." States: OFFLINE / SYNCING / ALL SYNCED.
9. **How it works** — 01 Select your friends · 02 Build your teams · 03 Play the match · 04 Watch your ranking change.
10. **Final CTA** — "READY TO PICKLE?" Your next match is waiting. GET STARTED.
11. **Footer.**

**Animation-ready:** give hero elements separate components and
`data-animate="hero-ball"`-style attributes (logo, heading, ball, paddle,
score card, rank counter, avatars). Add only light motion now. Respect
`prefers-reduced-motion`.

**Demo data rule:** the names and numbers above are marketing demo content
hard-coded in the landing page. They never touch the database or the app.

---

## 5. Profiles and PIN login

**`/profiles` — "WHO'S PLAYING?"** Grid of player cards (emoji avatar + name).
Players are identified by UUID; duplicate names are allowed and told apart by
avatar.

**Returning player:** select profile → "WELCOME BACK" → 6-digit PIN (masked,
numeric keypad) → Home.

**New player — `/create-profile`:** display name, emoji avatar, 6-digit PIN,
and the **group join code**. The join code is one shared secret I give my
friends; it keeps strangers from creating profiles.

**Forgot PIN:** "Forgot your PIN? Ask a PICKLE admin to reset it."

**How auth works (use this design):**
- Each player has a hidden Supabase Auth account: email `<player-uuid>@pickle.invalid`, password = the PIN. Players never see an email.
- Supabase handles hashing, sessions and sign-in rate limiting.
- Profile creation runs through an Edge Function that checks the join code (stored as a server secret), creates the auth user and player row, and returns.
- PIN reset runs through an admin-only Edge Function that changes only the auth password.
- Error messages stay generic ("PIN didn't match").
- Service-role key lives only in Edge Function secrets, never in `VITE_` vars or frontend code.

**Permanent identity:** player UUID never changes. A PIN reset leaves profile,
matches, rank and all stats untouched.

---

## 6. App navigation

Primary nav (bottom bar on mobile): **Home · Matches · Players · Rankings · Profile**.
Roulette, head-to-head, partners and rivalries are reached from within those
screens. Every screen has a friendly empty state for players with no matches.

---

## 7. Home

"GOOD EVENING, KEAN." Shows real data only: PickleRank, games played, win
rate, current streak, recent form, last match, top rival, best partner, any
match currently live (tap to spectate), and a big **New Match** button.
New players see an empty state that pushes them to play their first match.

---

## 8. Players and profiles

**Players:** searchable list with avatar, name, PickleRank, W/L.

**Player profile:** Overview (rank, games, wins, losses, win rate, streak,
form) · Match history · Rivals / head-to-head · Partners.

---

## 9. Pickle Roulette

Signature feature. The organizer:
- picks who's here today (up to 30)
- picks format: **doubles** (default) or **singles**
- picks number of courts available
- picks mode: **random** or **balanced**
- shuffles / reshuffles, then starts matches

**Rules:**
- Fill as many courts as possible (4 per doubles court, 2 per singles court).
- Extra players **sit out** and are shown clearly; the same person never sits out twice in a row when avoidable. Every selected player appears either on a court or in the sit-out list.
- **Random:** proper uniform shuffle.
- **Balanced:** split by PickleRank to minimize team-strength difference, and avoid repeating recent partners where practical.
- **Start Match** on a court creates that match with those exact teams.

---

## 10. Live scoring — highest priority

Designed first for 360–390px phones. The score dominates the screen.

```
MATCH #024
TEAM A  KEAN + ALEX   11
TEAM B  MARK + JAY     9
SERVER: KEAN (2)      GAME POINT
```

**Controls:** big **+1 Team A** / **+1 Team B** (rally winner), UNDO,
CORRECT SCORE, PAUSE, NOTE, FINISH. Score only moves down through Undo or
Correct Score. Use accessible in-app dialogs/sheets for confirmations.

**Status always visible:** current server, game status, offline, pending sync,
completed.

**Scoring rules:**
- One game per match, to 11, win by 2 (target and win-by configurable).
- Side-out scoring: only the serving team scores.
- **Doubles:** server 1 / server 2 rotation; the game starts at 0-0-2 (Team A serves first as server 2). Score call shown as `serving-receiving-server#`.
- **Singles:** one server per side; side-out on every lost rally.
- Pause/resume, undo, score correction, finish.

The scoring engine is a **pure function** in `src/domain/scoring.ts`: events
in, state out, no React. Document the rules in code comments.

---

## 11. Events — the source of truth for a match

Each match is a list of events. State = replay of events through the engine.

Event types: `MATCH_STARTED`, `RALLY_WON`, `MATCH_PAUSED`, `MATCH_RESUMED`,
`UNDO`, `SCORE_CORRECTED`, `NOTE_ADDED`, `MATCH_FINISHED`.

Fields: `event_id` (client UUID), `match_id`, `device_id`, `user_id`,
`seq` (per match), `type`, `data`, `created_at`, `sync_status`.

Events are append-only. Undo and corrections are new events that the engine
applies on replay.

**One scorer per match.** The player who starts a match is its scorer; only
the scorer's account may write events for it (enforced server-side). Everyone
else watches. A simple "Take over scoring" action lets another player become
scorer (server-side check that the match is active). With one writer per
match, two devices cannot write conflicting events.

---

## 12. Live spectator view — `/matches/:id`

Any logged-in player can open a live match and watch the score update in real
time via Supabase Realtime on `match_events` (read-only). Shows the same big
score, server, status and "LIVE" badge. When the spectator is offline it shows
the last known score labeled "Reconnecting…". Home and Matches list any live
matches.

---

## 13. Stats

All computed from completed matches, in `src/domain/`.

**PickleRank (Elo):**
- Start 1000, K = 32.
- Team rating = average of its players.
- Expected = 1 / (1 + 10^((opp − team) / 400)); each player gets
  K × (result − expected), rounded to the nearest integer at each match.
- Singles and doubles feed the same rating.
- **Always computed by replaying all completed matches**, ordered by
  `finished_at` then `match_id`. Ratings are never stored as editable values,
  so a match that syncs late still lands in the right order.
- Document formula, rounding and a worked example in `docs/RATING.md`.

**Head-to-head:** "Kean vs Alex" = completed matches where they were on
**opposite** teams. Matches, wins each, last result, recent results.

**Partner stats:** completed doubles matches where two players were on the
**same** team: games together, wins, win rate. Show each player's partners
and a group-wide **Best Duo** ranking (minimum 3 games together).

**Rivalries:** auto-derived from head-to-head (pairs with the most games
against each other and close records).

Show averages only where real score data exists. Empty data → honest empty state.

**Match history:** list + detail with teams, final score, date, duration,
rating change per player, sync status.

---

## 14. Offline-first and sync

Scoring never waits for the network.

```
TAP → scoring engine → UI → IndexedDB (Dexie) → sync queue → Supabase
```

Works fully offline: create/start match, score, undo, correct, pause, finish,
reload the app, read history. No "offline mode" toggle; it just works.

**Sync:**
- Persistent queue in IndexedDB survives restarts.
- Batches pending events; retries with backoff 1s → 2s → 4s … max 60s; resumes on reconnect.
- `event_id` is the primary key in Postgres; inserts use `ON CONFLICT DO NOTHING`, so retries are duplicate-safe.
- Each event gets an outcome: `SUCCESS`, `DUPLICATE`, `REJECTED` (e.g. not the scorer). Rejected events stay stored locally and are shown to the user; pending events are only removed once confirmed.

**Status pill (text + color):** ONLINE · OFFLINE — saved on this device ·
SYNCING — N pending · ALL SYNCED · SYNC ERROR.

**PWA:** manifest, local icons, service worker caching the app shell and
static assets, offline navigation fallback, installable. Service worker caches
static files only; app data goes through Dexie.

---

## 15. Database (Supabase migrations)

Tables: `players`, `matches`, `match_players` (match, player, team A/B),
`match_events`, `app_admins`.

- UUID primary keys, foreign keys, useful indexes.
- `matches`: id, created_by, scorer_id, format (singles/doubles), status
  (active, paused, completed, cancelled), target_points, win_by, final scores,
  location, notes, created_at, started_at, finished_at.
- `match_events.event_id` is the primary key.
- RLS on every table: logged-in players can read everything; only the
  scorer can insert events for a match; players can edit only their own
  profile; admin actions go through Edge Functions.
- First admin: I add myself with one SQL insert into `app_admins`. Document the command.

Write migrations locally in `supabase/migrations/`. I apply them to the
remote project myself; document how.

---

## 16. Admin — `/admin`

Visible only to admins. Search players, view profiles, reset a PIN, edit a
name or avatar. Reset changes the password only.

---

## 17. Routes

Public: `/`, `/profiles`, `/create-profile`, `/login/:playerId`
App: `/home`, `/matches`, `/matches/new` (roulette), `/matches/:id` (detail +
spectate), `/matches/:id/score`, `/players`, `/players/:id`, `/rankings`,
`/profile`, `/admin`

Add a `vercel.json` SPA rewrite so deep links work on refresh.

---

## 18. Code structure

```
src/
  app/        routes, layout, providers
  components/ shared UI
  pages/
  domain/     scoring.ts rating.ts stats.ts roulette.ts events.ts types.ts
  db/         Dexie schema + local repositories
  sync/       queue, backoff, uploader, realtime
  lib/        supabase client, env
supabase/
  migrations/
  functions/  create-profile, reset-pin
tests/
  unit/ e2e/
docs/
  ARCHITECTURE.md  (incl. offline + sync)
  RATING.md
README.md  SETUP.md  .env.example
```

Domain code is pure and fully unit-tested. Keep layers separate (UI / domain /
local DB / sync) without extra abstraction.

---

## 19. Responsive & accessibility

Verify at 360, 390, 430, 1280, 1440px. Mobile layouts are redesigned for the
small screen, with no horizontal scroll. Large touch targets, visible focus,
semantic HTML, keyboard navigation, accessible dialogs, good contrast,
reduced motion, status shown in text as well as color.

---

## 20. Tests

**Domain (Vitest):** doubles side-out + server rotation from 0-0-2; singles
serving; win by 2; custom target; pause/resume; undo; correction; finish;
Elo math + full replay ordering; W/L, streak, form; head-to-head; partner
stats + best duo; roulette random, balanced, multiple courts, sit-out
rotation, every player accounted for.

**Data/sync:** IndexedDB persistence across reload; queue persists across
restart; duplicate submit → one row; backoff; partial batch; rejected event
kept; PIN reset keeps player UUID and matches.

**UI:** landing renders; GET STARTED → `/profiles`; create-profile validation
(PIN = 6 digits, join code required); protected routes redirect; full scoring
flow; history; rankings; empty states; admin page hidden from non-admins.

**E2E (Playwright), the key scenario:** go online → set up a match → go
offline → play the whole game incl. one undo → finish → reload offline →
match and result still there → go online → events sync once (no duplicates)
→ remote matches local → rankings update.

Steps needing a live Supabase project: run them if configured, otherwise mark
them "not run — no backend".

---

## 21. Environment

`.env.example`:
```
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
```
Edge Function secrets (documented, not in the frontend): `SUPABASE_SERVICE_ROLE_KEY`,
`PICKLE_JOIN_CODE`. `.env.local` stays in `.gitignore`.

Without Supabase config the app runs in a clearly labeled **local demo mode**
(banner: "Demo mode — data stays on this device, login is not secure").

---

## 22. Docs

- **README.md** — overview, stack, run locally, scripts, tests, build.
- **SETUP.md** — beginner step-by-step: create Supabase project, apply migrations, set secrets, deploy Edge Functions, make yourself admin, deploy to Vercel. Note: free Supabase projects pause after ~1 week of no activity; how to un-pause.
- **docs/ARCHITECTURE.md** — layers, event model, offline + sync, auth design.
- **docs/RATING.md** — PickleRank formula and worked example.

---

## 23. Milestones

**M1 — Foundation, landing, scoring (local)**
Project setup, design system, landing page, profiles + PIN UI (demo mode),
scoring engine + events, live scoring screen, Dexie persistence, match
history list. *Green when:* a full doubles game can be scored on a 390px
screen, survives reload, and appears in history; all domain tests pass.

**M2 — Backend, auth, sync, ranks**
Migrations + RLS, Edge Functions (create-profile, reset-pin), real PIN login,
sync queue, PickleRank, rankings page, player profiles, PWA. *Green when:*
the offline E2E scenario passes against a configured backend (or every
backend step is clearly marked not run).

**M3 — Social layer**
Roulette (multi-court, sit-outs), spectator view, head-to-head, partner stats,
best duo, rivalries, home dashboard, admin, docs complete. *Green when:*
every test in section 20 passes or is reported with its reason.

---

## 24. Rules

1. Landing page is public and comes first; GET STARTED → `/profiles`.
2. Login is profile + PIN only.
3. Scoring is instant and works offline.
4. Every stat comes from real completed matches; demo data lives only on the landing page.
5. Retries never duplicate events.
6. PIN reset keeps identity and history.
7. Server secrets live only in Edge Function secrets.
8. I handle deploying, pushing, and applying migrations to the remote database. Commit locally at each green milestone.

---

## 25. Final report

For each milestone, list:
- **Verified working**
- **Built but not fully verified**
- **Not built**
- **Blocked** (needs credentials/infrastructure)

Include actual test and build output summaries, and the exact steps I need to
take next.
