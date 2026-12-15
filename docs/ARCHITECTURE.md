# PICKLE architecture

A phone-first PWA. Scoring never waits for the network: everything is written
to the phone first and synced to Supabase when there is a connection.

```
TAP → scoring engine → UI → IndexedDB (Dexie) → sync queue → Supabase
```

## Layers

| Layer | Where | Does |
|---|---|---|
| Domain | `src/domain/` | Pure logic: side-out scoring engine (`scoring.ts`), PickleRank Elo (`rating.ts`), stats, partners/rivals (`profile.ts`). No I/O. |
| Local data | `src/db/` | Dexie schema and repositories. The app reads only from here (`useLiveQuery`). DB `pickle` in demo mode, `pickle-live` with a backend. |
| Sync | `src/sync/` | Push queue + pull of my groups and my matches; overall rankings client with an offline cache. |
| App | `src/app/`, `src/pages/` | Routes, session, groups, pages. The landing page is its own bundle; everything else loads through a lazy `AppShell`. |
| Backend | `supabase/` | Postgres with RLS, Edge Functions (Deno), SQL tests. |

## Event model

A match is a list of events (`MATCH_STARTED`, `RALLY_WON`, `UNDO`,
`SCORE_CORRECTED`, `MATCH_PAUSED`, `MATCH_RESUMED`, `NOTE_ADDED`,
`MATCH_FINISHED`) with a client-made
`event_id` and a per-match `seq`. The score is always replayed from the events,
so undo and corrections are just more events. Only the match's scorer appends
events.

## Offline + sync

- Every event is stored in Dexie first, marked pending.
- The sync engine pushes match rows, rosters and events in batches. `event_id`
  is the Postgres primary key and inserts ignore duplicates, so retries can
  never double-count. Rosters use `resolution=ignore-duplicates` (there is no
  UPDATE grant). Backoff 1s → 2s → 4s … max 60s; resumes on reconnect.
- Each event ends as success, duplicate or rejected; rejected events stay
  local and are shown. The status pill reads *Offline — saved on this device*,
  *Syncing — N pending*, *Retrying — N waiting*, *All synced* or *Sync paused*.
- Pull brings in my groups' matches plus any match I'm rostered in, so a
  group I left keeps its matches in my history.
- After a completed match uploads, the app asks `recompute-ratings` to rebuild
  overall and group ratings (watermark in `rating_runs`; overlapping runs are
  safe — upserts only).
- Overall rankings, other players' history and their groups come from the
  server and are cached in `db.meta`; offline they show the cached copy with
  "Updated <time>".

## Pickle Roulette and who scores

`src/domain/roulette.ts` is a **rolling court queue**: courts fill from the
front of the waiting line, and a finished court's players go to the back, so
whoever sat out plays next. Random = Fisher–Yates; balanced = group by rating,
then the team split with the smallest rating gap (recent partners cost 40
points).

**Shared session (M4).** The session is a row in `roulette_sessions` (one
active per group): `state` is `{target, session}` as JSON, plus a `version`.
Every change is an action (`src/domain/rouletteActions.ts`: attach, next,
reshuffle, add, remove) with a guard that makes it a no-op once it no longer
applies, and a seed for its random draws. `src/app/sharedRoulette.ts` keeps a
per-group queue of this phone's actions in `localStorage`, replays each on the
latest server state and saves with `roulette_save(session, version, state)`;
a stale version (`40001`) means reload and replay, so another phone's change
is never overwritten and two taps on Next advance a court once. Offline, the
actions wait and the board shows them on top of the last known copy. Who may
do what is checked in the app (`allowed`); the server checks membership, the
version, and that only the organizer changes format, mode, target or court
count (`roulette_open`, `roulette_handover`, `roulette_end`). Realtime on
`roulette_sessions` plus a 10 s poll refresh the board. Demo mode uses the same
`RouletteStore` interface over `localStorage` (`src/app/rouletteStore.ts`).

The phone that starts a court is its scorer. `take_over_scoring` (SQL) lets a
player on that court, the match's creator, or the organizer of the group's
active Roulette session become the scorer; the old
phone's unsynced events then clash on `(match_id, seq)` and are rejected. A
court nobody scored live gets **Enter final score**: a `SCORE_CORRECTED` to the
final score plus `MATCH_FINISHED`, so ratings count it like any match.

## Live watching

`src/sync/liveMatch.ts`: while a match is open and live, Supabase Realtime
(`matches` and `match_events` are in the `supabase_realtime` publication; RLS
still filters rows) nudges the normal sync pull, backed by a 10 s poll.
Offline, the screen says *Reconnecting…* over the last known score.

## Admin

`/admin` is for players in `app_admins` (link on Profile; everyone else is sent
Home). Includes Players (search, open profile, edit name/avatar via `admin-edit-player`,
reset PIN via `reset-pin`, view/unlock `pin_attempts` lockouts, grant/revoke admin
roles with last-admin protection), Overview (metrics strip, manual `recompute-ratings`
trigger, QA Sandbox reset), Groups moderation (search by name/code, rename, rotate
code, promote host, remove member), Matches inspector (`match_events` stream viewer
and match voiding with rating recompute), and an `admin_audit_logs` timeline via the
`admin-ops` Edge Function. In demo mode, the first profile on the phone (plus any
local-granted admins) acts as admin.

## PWA

`vite-plugin-pwa` (generateSW). The service worker precaches the built app —
every JS/CSS chunk, fonts, icons — and serves `index.html` for any route, so
the app opens offline on any page. It never caches Supabase calls; app data
lives in Dexie. Updates use `registerType: 'prompt'`: the *New version* bar
waits for a tap and is hidden on the score screen. `sw.js` is served
`no-cache` so updates are seen.

## Auth and the PIN lock

- Profiles are made by the `create-profile` function (name, avatar, 6-digit
  PIN). There is no email sign-up.
- Sign-in goes through `sign-in`: `reserve_pin_attempt` in SQL allows 5 wrong
  PINs, then locks the profile for 15 minutes (a correct PIN is refused while
  locked). The Auth password is HMAC-SHA256(`PIN_PEPPER`, "id:pin"), so the PIN
  never is the password and the pepper never leaves the function.
- The service-role key and `PIN_PEPPER` exist only as Edge Function secrets
  (and, for the E2E runner, in the git-ignored `.env.e2e.local`). Never `VITE_`.

## Groups

Reclub-style: each group has members (host/member), a join code (visible to
members only), its own rankings and match history. Matches belong to one
group; every roster player must be a member when the match is created (SQL
trigger). Shared across groups: your own history and one overall PickleRank
for everyone. Functions: `create-group`, `join-group` (10 wrong codes an hour),
`manage-group` (rename, reset code, remove, make host, leave — the last host
can't leave while others remain), `find-players` (sign-in search by name with
group names), `reset-pin` and `admin-edit-player` (admins).

## Games (M10)

Hosts post a game (when, where, optional note, optional player limit 4–64);
members answer Going, Maybe or Can't. Tables `games` and `game_rsvps`: members
of the group can read them, and all writes go through RPCs (`game_post`,
`game_edit`, `game_cancel`, `game_rsvp`); a game is over 6 hours after it
starts, and from then (or once cancelled) it takes no answers or edits. The lineup (`src/domain/games.ts`): the first `cap`
people to say Going are in, in the order they said it (`going_since`), and the
rest wait in that order. When someone leaves, the first on the waitlist moves
in and gets a "You're in" alert. Other alerts: new game and cancelled (the
Games switch), and an hour-before reminder (the Reminders switch, from the
`game-reminders` cron job every 5 minutes).

Answers tapped with no signal wait on the phone (`pickle.gameAnswers`) and are
sent when it's back online, the latest answer per game; one the server refuses
is shown on the game page. Join links: `/join/<code>` (also in the invite QR)
works signed out: the code waits in this tab (`pickle.pendingJoin`) until
someone signs in, then the join resumes once.

Roulette from a game (Part 2): "Start Roulette" opens `/play?group=<g>&game=<id>`,
and setup ticks the game's Going players who are in (not the waitlist). On the
board the organizer can `swap` a player on a court that hasn't started for
someone waiting, and `move` people in the line (`src/domain/rouletteActions.ts`,
no-ops once they no longer apply). "Sit out a round" puts you at the back of the
line: a member's phone sends it as leave + arrive, because the server (M5
rules) lets only the organizer reorder the line. The saved session shape is
unchanged.

## Achievements (M11)

Eleven badges (`src/domain/achievements.ts`), worked out on the phone from a
player's finished games: no server table. Games are replayed in finish order
(then match id), so each badge's "earned" date is the game that reached its
goal. The section sits in `PlayerOverview` (Me and every player page): up to
four earned badges, newest first, and "See all" with progress. If later history
pages couldn't load, it says some games aren't loaded yet.

## Activity (M12)

`/activity` lists the last 30 days in your groups, built on the phone; there's no server table.

- **Sources:**
  - finished matches and group members, from Dexie (synced);
  - upcoming games, from `useGames`, with `createdAt`/`updatedAt` and `GameStore.myAnswers` (a queued offline answer wins);
  - finished tournaments, from `useTournaments`, with `updatedAt`;
  - your own badges, from `achievements()`.
- **Assembly:** `buildActivity()` in `src/domain/activity.ts` is pure. Item ids are `kind:sourceId`, so a re-sync never duplicates an item.
- **For you:** your results, games waiting for your answer, cancellations of games you said Going or Maybe to, your titles and your badges.
- **Unread:** the Home bell shows a dot when a For-you item is newer than `pickle.activity.seen.<playerId>`, which is stamped when Activity loads. Read state is per phone.
- **Limit:** game items exist only while the game is upcoming, because the games list only fetches games that haven't happened yet.

## Seasons (M13)

- **Group rankings are seasonal.** Seasons are calendar quarters in the phone's local time, with ids like `2026-Q4` (`src/domain/seasons.ts`). No server table is needed: every phone works out the same windows.
- **How a season is scored.** `buildGroupSeasons` (`src/app/league.ts`) runs the normal `buildGroupLeague` on only the matches finished in each window. Everyone starts the season at 1000.
- **What is not seasonal.** `rating.ts`, all-time PickleRank, player pages, match rating changes and the server-computed Overall board are unchanged.
- **Champion.** The best-ranked player with at least `CHAMPION_MIN_MATCHES` (5) matches that season. If no one has 5, there is no champion.
- **The board.** `GroupBoard` has a Season picker (This season / All time / past seasons), a champion card for past seasons, and a Past seasons list. The choice is kept on screen only, not in the URL.

## Double elimination and breakdown (M14)

- **Double elimination.** `double_elim` in `src/domain/tournament.ts` works out the winners bracket (`b{round}-{i}`), the losers bracket (`l{round}-{i}`, stage `losers`) and the grand final (`gf`, plus `gf2` if the losers-side team wins it), all from the stored state plus finished matches.
- **Byes.** A bye is an internal sentinel that always loses. Games against a bye are never returned.
- **Stats breakdown.** `src/domain/breakdown.ts` covers close games (2 points or fewer), average margin, the singles vs doubles split, best partners, and the toughest and favourite opponents (3 or more games). It is fed by `toDetailGame` in `src/app/analyticsHooks.ts`.

## Rivalries and share cards (M15)

- **Rivalries (`src/domain/rivalry.ts`).** `rivalrySummary` computes against vs together records, singles vs doubles splits, recent head-to-head results, and rivalry labels (`Close rivalry`, `Leading`, `Trailing`) while preserving `src/domain/profile.ts` definitions. `rivalHighlights` identifies most-played (2+ games), closest (3+ games), and most-wins opponents. `RivalryPanel` renders this in both `PlayerOverview` and `PlayerStats` Compare, respecting group/format filters and flagging incomplete history.
- **Share cards (`src/domain/shareCard.ts`, `src/lib/shareCardExport.ts`).** Pure SVG builders for 6 eligible card types (completed match, head-to-head rivalry, past season champion with 5+ games, best duo with 3+ games, earned achievement, and collectible player profile flex card with PickleRank, aura, equipped VFX, titles, and top kudos) at `1080×1350` (portrait) and `1080×1080` (square). `ShareCardSheet` previews the card and rasterizes it client-side via `<canvas>` to a PNG `Blob` for download or Web Share API file sharing (with cancellation and fallback handling).

## In-app inbox (M16 + M20A)

- **Inbox (`src/domain/inbox.ts`, `src/app/inbox.ts`).** `buildInbox` derives personal, actionable items (live matches, called tournament courts, unanswered upcoming games, cancelled games you answered, earned badges, personal results, tournament wins, and grouped received Kudos per match/sender) from local/synced data. Per-player read and dismissed sets are persisted in `localStorage` (`pickle.inbox.v1.<playerId>`).

## Tournament Spectator View (M20C)

- **Public read-only view (`/watch/tournament/:id`, `src/pages/TournamentWatchPage.tsx`, `src/app/spectator.ts`).** Accessible without signing in via the `public_tournament_view(uuid)` RPC (exposing only public tournament state, live court scores, and participating player display names/avatars — never PINs or group join codes). Reuses `TournamentStandings` and `TournamentBracket` (`src/components/TournamentBoard.tsx`) and auto-refreshes every 10s while live. Organizers and members can share the link from `TournamentPage`.
- **UI (`src/pages/InboxPage.tsx`).** Mounted at `/inbox` and linked from `ActivityPage` with an unread counter. Supports `All` / `Unread` filtering, mark-read on click or button, mark-all-read, and dismiss.

## Profile Auras, Particle FX & Kudos (M18 + M19)

- **Profile Auras & Particle FX (`src/domain/achievements.ts`, `src/domain/particleFx.ts`, `src/app/particleFx.ts`).** `profileAura` derives tier (`common`, `rare`, `epic`, `mythic`), XP, and level from earned badges, styling the profile hero card and avatar halo in `PlayerOverview`. Twelve animated SVG particle overlays (`Solar Embers`, `Plasma Arcs`, `Frost Shards`, `Verdant Spores`, `Prism Nova`, `Tidal Mist`, `Court Sparks`, `Fan Favorite`, `Rivalry Clash`, `Hot Streak`, `Crown Fall`, `Void Aurora`) unlock across Aura/XP levels, Kudos, Rivalries, Win Streaks, and Season Championships (`fxProgress`), and can be live-previewed (even before unlocking) and equipped in `ParticleFxSheet`. Equipped FX syncs via `players.equipped_fx` (with `pickle.fx.v1.<playerId>` offline cache), tints subtle avatar rings on `RankingsPage` and `ActivityPage`, and accents non-match `ShareCard` graphics, while keeping `ScorePage` clean and respecting `prefers-reduced-motion`.
- **Post-game Kudos (`src/domain/kudos.ts`, `src/app/kudos.ts`).** 21 Reclub-style tags across On-court skills (11) and Community & mindset (10). Players can award up to 3 tags per teammate/opponent on completed matches in `MatchDetailPage` (`KudosSheet`), and received counts appear on each player's profile (`ProfileKudos`), cached in `localStorage` (`pickle.kudos.v1`) and synced to `public.player_kudos`. In M21D, inserting into `player_kudos` queues a `kind = 'kudos'` push event (`private.queue_kudos_push`) for recipients with `alert_kudos` enabled (`AlertsSettings.tsx`), dispatched by `push-dispatch` via `computeKudosAlerts` with per-match collapse tags (`kudos-<matchId>-<fromId>`).

## Security headers

`vercel.json` sends a CSP (`default-src 'self'`; `connect-src` only the app and
the Supabase project; `frame-ancestors 'none'`; no inline scripts), plus
`nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY` and a
`Permissions-Policy`. `vite preview` sends the same headers (read from
`vercel.json`), and `tests/e2e/headers.spec.ts` checks them.

## Tests

| Suite | Runs | Covers |
|---|---|---|
| `npm test` | Vitest + RTL, jsdom | domain (incl. roulette), repos, sync engine with a fake server, every page, admin |
| `npm run test:build` | Vitest on `dist/` | landing bundle has no app code; every chunk precached |
| `supabase/tests/groups.sql` | SQL via `execute_sql`, rolls back | RLS, membership trigger, PIN lock |
| `supabase/tests/takeover.sql` | SQL via `execute_sql`, rolls back | who may take over scoring |
| `npm run e2e` | Playwright, Chromium 390×844, local only | headers + CSP, reduced motion, offline match, live watching + scoring handoff, shared Roulette, and M18–M20 live checks (route health, VFX sheet, Profile Share Card, Kudos sync to Inbox, read-only spectator link) — against the live backend (self-cleaning) |
