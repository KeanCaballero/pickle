# PICKLE: final report

**Date:** 2026-12-05. **Live site:** https://pickle-hq.vercel.app
**Code:** `main` at 59cf8e5 (PR #6, M3, merged and deployed).

This is the report asked for in master prompt §25. All three milestones in
§23 are finished.

## Latest results (run 2026-12-05 on `main`)

| Check | Command | Result |
|---|---|---|
| Typecheck | `npm run typecheck` | clean, no errors |
| Unit and UI tests | `npm test` | **218 passed / 218**, 23 files |
| Production build | `npm run build` | built in 2.8 s; service worker precaches 48 files (1018 KiB) |
| Build checks | `npm run test:build` | 2 / 2 (last run before merge) |
| E2E against live Supabase | `npm run e2e` | **9 / 9** (last run before merge), with test data cleaned up afterwards |
| Database SQL tests | `supabase/tests/groups.sql`, `takeover.sql` | both pass on the live project |
| Production deploy | Vercel `pickle-hq` | READY for 59cf8e5; live `sw.js` lists the Roulette and Admin pages |

---

## M1: Foundation, landing, scoring (local)

**Verified working**
- Public landing page, and GET STARTED → `/profiles` (UI test, browser check).
- Design system: Archivo type, tokens, and a 390 px layout.
- Profiles with a 6-digit PIN, with input checks (UI tests).
- Scoring engine as events: doubles side-out and server rotation from 0-0-2,
  singles, win by 2, custom target, pause/resume, undo, correction, finish
  (`scoring.test.ts`).
- Live scoring screen. A full doubles game can be scored at 390 px
  (`scoring-flow.test.tsx`, browser).
- Dexie persistence that survives a reload (`repo.test.ts`, "survives
  reopening the database").
- Match history list.

**Built but not fully verified:** none.
**Not built:** none.
**Blocked:** none.

## M2: Backend, auth, sync, ranks

**Verified working**
- Migrations with RLS, applied to project `akigjduhvcqgvqlylcic`.
  `groups.sql` passes.
- Edge Functions `create-profile` and `reset-pin` are deployed.
  - `reset-pin` only changes the login password (`updateUserById`), so the
    player's id and matches stay.
  - The Admin UI test checks that the player keeps their id.
- Real PIN login, plus a PIN lock (`pin-lock.test.ts`).
- Sync queue (`sync.test.ts`):
  - A duplicate submit gives one row.
  - In a partial batch, only the clashing row is rejected.
  - A rejected match is kept and never retried.
  - Retry backoff of 1 s, 2 s, 4 s, capped at 60 s.
  - Expired sessions pause sync.
  - One sync runs at a time.
- PickleRank (Elo), with full replay ordering (`rating.test.ts`,
  `overall*.test.ts`). Rankings page and player profiles.
- PWA:
  - Install manifest, offline precache, and a "New version… Reload" bar
    (`update-bar.test.tsx`).
  - Service worker registers (E2E).
  - Code split, with the landing page separate from the app.
- Vercel security headers and CSP. The E2E checks the headers and finds no CSP
  violations.
- **Key offline E2E scenario** (`offline-match.spec.ts`) passes against the
  live backend:
  - Go offline, play the whole game including an undo, finish, and reload
    while still offline.
  - Go back online. The match syncs once with no duplicates, and the
    rankings update.
- Browser checks: 430 px, keyboard only, and reduced motion
  (`motion.spec.ts`).

**Built but not fully verified:** none.
**Not built:** none.
**Blocked:** none.

## M3: Social layer

**Verified working**
- **Pickle Roulette** (`/matches/new`):
  - Several courts, with a rolling waiting line so nobody sits out twice in a
    row when that can be avoided.
  - Random or balanced teams. Every player is accounted for, up to 30.
  - People can be added or removed mid-session.
  - Covered by `roulette.test.ts` (16 tests) and `roulette-page.test.tsx`
    (9), plus a browser check.
- **Who scores:**
  - The organizer scores by default.
  - Any player on the court can take over with "Score this match".
  - The organizer can take a court back.
  - "Enter final score" works for courts with no signal.
  - Covered by the `take_over_scoring` migration, `takeover.sql`,
    `live-match.spec.ts` and `repo.test.ts`.
- **Live spectator view** (`/matches/:id`):
  - Supabase Realtime, with a 10 s poll as backup.
  - "Reconnecting…" shows when offline.
  - The E2E has a spectator see the score go 0 → 1 live.
- **Stats:** head-to-head, partner stats, best duo, top rival, and a Home
  "Your game" card (`profile.test.ts`, `home.test.tsx`,
  `league-pages.test.tsx`).
- **Admin** (`/admin`):
  - Hidden from non-admins (`admin.test.tsx`).
  - Search, profile, PIN reset, and name or avatar edits through the deployed
    `admin-edit-player` function.
  - That function returns 401 to non-admins (checked live).
- **Docs:** `SETUP.md` (a beginner guide), `README.md`,
  `docs/ARCHITECTURE.md`, `docs/RATING.md`, and the M3 design spec.

**Built but not fully verified**
- **A tap right after a scoring takeover.** In the first live E2E run, the
  new scorer's first tap after taking over did not count. The next 4 runs
  passed, and the test now waits for the tap to register. The cause is not
  confirmed. Watch for a missed point right after a handoff in real play.
- **Realtime with many spectators.** It was tested with one spectator only.
  Load from a full group watching at once has not been measured.

**Not built** (deliberately left out of M3; see the design spec)
- A Roulette session shared across phones. Today the session lives on the
  organizer's phone.
- Court names and locations.
- Tournament brackets.

**Blocked:** none.

---

## Known items carried forward

- **Supabase advisors:** the same known warnings as in M2, and nothing new
  from M3.
- **Free Supabase projects pause after a week without use.** `SETUP.md`
  explains how to un-pause one.
- **claude-mem memory plugin:** signed out (an assistant-side tool, not part
  of the app). Run `/login` in Claude Code.

## What you do next

1. **Play a real session.** Open the site, go to New match, choose who's
   here, Spin, then Start each court. Let players tap "Score this match" on
   their own phones.
2. **Note what feels slow or confusing,** and any missed point after a
   scoring handoff.
3. **Pick M4 from what you noticed.** The likely candidates are a shared
   Roulette session, court names, or tournaments.
4. **Keep Supabase awake.** If the site says it can't reach the server after
   a quiet week, follow the un-pause step in `SETUP.md`.
