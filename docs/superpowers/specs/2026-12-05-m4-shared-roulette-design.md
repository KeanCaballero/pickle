# M4: Shared Roulette session (design)

**Status:** decided by Claude on Kean's go-ahead ("just proceed whats good for
you"), 2026-12-05. Built on `feat/m4-shared-roulette`.

## Why

In M3 the Roulette session lives only on the organizer's phone. Nobody else
can see which court they're on or when they're up, and the line stops moving
while the organizer is busy playing. M4 puts the session on the server for
the group: everyone sees the board, and players can move their own court
along.

## Who can do what (Kean: "both")

| Action | Organizer | Player in the group |
|---|---|---|
| Open a session (Spin) | yes, and whoever opens it becomes the organizer | yes |
| Re-shuffle / new teams | yes | no |
| Add or remove someone | anyone | only themselves ("I'm here" / "I'm leaving") |
| Start a court, Next match | any court | only a court they're playing on |
| Score, take over scoring, final score | as in M3 | as in M3 |
| Make someone else the organizer | yes | no; but if the organizer has left the group, any member can claim it |
| End the session | yes | no |

Everyone in the group sees the live board: courts, teams, live scores, the
waiting line in order, and a personal line at the top: "You're on Court 2",
"You're #3 in line", or "Not playing today" with an "I'm here" button.

The organizer of a group's active session can also take over scoring on any
unfinished match in that group, including courts a player started.

## Approaches considered

1. **Server row with the whole session as JSON, plus a version number
   (chosen).** Each change reads the latest state, applies the same pure
   Roulette functions as M3, and saves only if the version hasn't moved. On a
   clash it re-reads and re-applies. This reuses all of `domain/roulette.ts`
   and needs one table and a few small functions.
2. **Server tables per court and queue entry, with the logic in SQL.** The
   server is the referee for every rule, but it means rewriting the rolling
   queue and team balancing in SQL. Too much for the gain.
3. **Organizer's phone stays the source and broadcasts it.** Cheap, but if
   the organizer's phone sleeps or loses signal the board freezes, which is
   exactly the problem.

## Decisions

### Server (`roulette_sessions`)
- One row per session: group, organizer, `state` (JSON: target and the M3
  `Session`), `version`, status `active` or `ended`, and timestamps. At most
  one active session per group (unique partial index).
- RLS: group members can read. There are no direct writes; writes go through
  RPCs (security definer, member check, `search_path = ''`):
  - `roulette_open(group, state)`: fails if the group already has an active
    session.
  - `roulette_save(session, version, state)`:
    - Returns the new version.
    - A stale version raises `40001`.
    - A non-organizer cannot change format, teams mode, target or the number
      of courts.
  - `roulette_handover(session, player)`: organizer only, or anyone once the
    organizer has left the group. The new organizer must be a member.
  - `roulette_end(session)`: organizer only.
- `take_over_scoring` also allows the organizer of the group's active
  session.
- Realtime: `roulette_sessions` is added to the publication. RLS decides who
  receives what.

### Changes are actions, replayed on the latest state
- `attach(court, matchId)`, `next(court, matchId, seed)`, `reshuffle(seed)`,
  `add(player, seed)` and `remove(player, seed)`.
- Each has a guard that makes it a no-op if it no longer applies, so two
  phones tapping Next on the same finished court advance it once:
  - `attach` only fills a court that has teams and no match.
  - `next` only clears the court if it still holds that match.
- Random draws use the action's seed, so the teams a phone shows are the
  teams that get saved, unless someone else changed the board in between.

### Offline
- The board shows the last known state.
- Players and organizer can still start, advance and add/remove. Those
  actions wait in a queue on the phone (shown as "Offline · 2 changes waiting")
  and send, in order, when the signal is back.
- Opening, ending and handing over need a connection.
- Scoring stays fully offline, as in M1–M3.

### Demo mode
The same store interface backed by localStorage, so demo mode and the tests
need no server.

### UI (`/matches/new`)
- The group picker sits on top.
- No active session for the group: show the M3 setup, where Spin opens a
  shared session.
- Active session: show the board, with buttons per the table above.
- The board refreshes on Realtime changes and a 10 s poll, and also triggers
  the normal match sync so other phones' courts show live scores.
- The old device-only session (`pickle.roulette` in localStorage) is dropped.

## Not in M4
- A Home-page card for "open play is on".
- Push notifications ("you're up").
- Court names.
- Several sessions in one group at once.
- Server-side checks of every queue rule (for example, a member reshuffling
  through the API). Those rules are enforced in the app; the server checks
  membership, the version and the session settings.
