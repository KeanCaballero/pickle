# M3 — Social layer (design)

**Status:** decided by Claude on Kean's go-ahead ("just you decide … I'll
change it when it needs improvement"), 2026-12-05. Built on `feat/m3`.

## Why

Master prompt §9, §12, §7, §16, §22, §23 (M3): run a whole open-play session
from one phone, let anyone watch a game live, and finish the admin and docs.

## Decisions

### Pickle Roulette (`/matches/new`)
- Organizer picks the group, who's here (up to 30), doubles/singles, play-to,
  number of courts, random or balanced.
- **Rolling court queue**, not rounds. Shuffle fills as many courts as possible;
  everyone else waits in a line. When a court's match finishes, its players go
  to the back of the line and the front of the line fills that court. People
  who waited play next, so nobody sits out twice in a row when avoidable.
- **Random:** Fisher–Yates shuffle. **Balanced:** players on court sorted by
  rating (the group's PickleRank), grouped by level, and each court's teams
  split to minimize the team-rating gap; recent partners are avoided on ties.
- Each court has its own **Start**. Starting does not leave the page, so the
  organizer can start every court. **Re-shuffle** only touches unstarted courts.
- The session (who's here, line, courts) lives on the organizer's phone
  (localStorage), so it works offline. Add/remove people mid-session.
- "Pick teams myself" keeps the old manual setup.

### Who scores
- The organizer's phone is the scorer for every match it starts.
- **Any player on that court** can open the match and tap **Score this match**
  (server `take_over_scoring`, needs a connection once). After that they can
  score offline; it syncs later.
- **No signal on court?** The organizer keeps scoring that court, or taps
  **Enter final score** (e.g. 11–7) after the game. Stored as a
  `SCORE_CORRECTED` + `MATCH_FINISHED`, so ratings and stats count it.
- **Organizer can take a court back.** Migration: `take_over_scoring` also
  allows the match's creator. One phone scores at a time; the old phone's late
  events are rejected (existing seq rule), and it shows who scores now.

### Live spectator (`/matches/:id`)
- Supabase Realtime on `match_events` and `matches` (migration adds them to
  the `supabase_realtime` publication; RLS still decides who sees what).
- A change is a nudge to run the normal sync pull, so the data path stays one
  path. A 10 s poll backs Realtime up. Offline → "Reconnecting…" with the last
  known score.

### Home dashboard
Adds current streak, top rival, best partner and last match to the existing
PickleRank / win rate / form / live-now cards.

### Admin (`/admin`)
- Admins only (`app_admins`); nav link and route hidden from everyone else.
- Search players by name, open a profile, reset a PIN (existing `reset-pin`),
  edit name or avatar (new `admin-edit-player` Edge Function, service role,
  admin check like `reset-pin`).
- Demo mode: the first profile created on the device is the admin (labelled
  demo, not secure).

### Docs
`SETUP.md` (beginner steps incl. making yourself admin and un-pausing a free
Supabase project), README/ARCHITECTURE updates.

## Not in M3
Shared sessions across phones, court names/locations, tournament brackets.
