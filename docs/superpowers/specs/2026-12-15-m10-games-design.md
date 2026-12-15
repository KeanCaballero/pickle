# M10 — Games, RSVP, QR invites and Roulette controls (design)

Status: draft for approval · 2026-12-15

## Why

Today Kean's crew organises every session in a group chat: someone posts
"Sunday 7pm?", people reply who's coming, and on the night someone types the
names into Roulette. PICKLE already knows the group, its members and how to run
the courts, so M10 moves that thread into the app. The app can then:
- post the game;
- collect the answers;
- remind people;
- fill Roulette with whoever said yes.

QR invites make getting a new player into the group one scan instead of reading
out a code. The Roulette controls held back from M9 (swapping players and moving
the waiting line) finish the on-court half.

Success means a host can post Sunday's game in under a minute, members answer
from a push alert, and on the night Roulette starts with the right people
without typing anyone in.

## Goals

**Part 1 (PR 1): games, RSVP, QR, alerts.**

1. **Hosts post a game** for their group with:
   - day and time;
   - place (free text);
   - an optional note;
   - an optional player limit.
2. **Members answer Going, Maybe or Can't.** Everyone in the group sees who answered what.
3. **Waitlist.** When a game has a limit and is full, extra "Going" answers wait in order. When someone in the game changes to Maybe or Can't, the first person waiting moves in automatically and gets a "You're in" alert.
4. **Hosts can edit or cancel a game.** "Post again next week" copies a game seven days later.
5. **Where games show:**
   - **Home** shows your next game with your answer buttons;
   - **the group page** shows the group's upcoming games;
   - **each game has its own page.**
6. **Alerts** (using the M7 alerts system):
   - "New game" to members when a game is posted;
   - a reminder 1 hour before, to people going;
   - "You're in" when you move off the waitlist;
   - "Cancelled" to people going or maybe.
7. **QR invite.** The group page's invite sheet shows:
   - a QR code;
   - the join link;
   - a Share button;
   - the code.

   Scanning opens `/join/<code>`, which joins the group after sign-in (or profile creation). Resetting the join code makes old QR codes stop working.

**Part 2 (PR 2): Roulette from a game, and controls.**

8. **Start Roulette from a game.** The game page has "Start Roulette". The setup screen opens with every Going player ticked, waitlisted players listed unticked, and the host unticks no-shows.
9. **Swap.** The organizer swaps a player on a court that hasn't started its match for someone in the waiting line.
10. **Move in the line.** The organizer moves a waiting player up or down. Any player can "Sit out a round" (move themselves to the back of the line).

## Non-goals

- **No repeating schedules.** "Post again next week" is the only repeat.
- **No calendar sync or .ics export.**
- **No guests.** Only group members RSVP; someone new joins the group first, which the QR code makes quick.
- **No chat or comments on a game.** The note is the host's only text.
- **No court booking, payments or maps.**
- **No swapping a player mid-match.** A started match keeps its roster; the existing "leaving" still covers someone who has to go.
- **No Achievements, feed or seasons.** Those are M11–M13.

## Anti-goals (a failure even if it "works")

- An RSVP tapped offline that silently never arrives.
- A waitlisted player who thinks they're in. The page and Home must say "Waitlist #2", never "Going".
- Alert spam. A game causes at most these per person:
  - one "New game";
  - one reminder;
  - one "You're in" per move off the waitlist;
  - one "Cancelled".

  Editing a game sends nothing.
- A join link that shows group data to someone who isn't a member before they have joined.
- Breaking a Roulette session already saved in the old shape. Part 2 must read today's saved state unchanged.
- Any change to scoring, ratings or sync of matches.

## Constraints

- **Stack and rules from M9 stay:**
  - the `src/ui/` kit and both themes;
  - WCAG 2.2 AA;
  - 44px targets;
  - the CSP (no external scripts or fonts);
  - demo mode works with no server.
- **One new migration (Part 1)**, `m10_games`. It is shown to Kean before it is applied. Part 2 needs no server change: Roulette actions are replayed in the app, and the server only checks membership and version (M4).
- **Writes go through RPCs, as for tournaments.** Members can read their groups' games and answers through RLS, and nobody writes those tables directly.
- **One new dependency:** a small QR library with no dependencies of its own. It is pinned, and loaded only when the invite sheet opens so it doesn't grow the first load. The builder picks it; `qrcode-generator` fits.
- **Times are stored as `timestamptz`** and shown in the phone's local time.

## Approaches considered

| Approach | Trade-off |
|---|---|
| **A · Stored online, offline RSVPs wait** ✅ chosen | Games and answers live in Supabase like tournaments, with Realtime plus a poll. An answer tapped without signal is kept on the phone and sent on reconnect, the way Roulette actions are. Proven pattern, modest size. |
| B · Fully offline, like scores | Every answer goes through the Dexie event log and sync engine. Works anywhere but roughly doubles the work, and people mostly RSVP at home. |
| C · Games inside the Roulette session | Cheapest, but a game for Sunday isn't a Roulette session and it tangles Part 2. Dropped. |

## How it works (decided)

### Data (migration `m10_games`)

**`games` table:**
- `id`, `group_id`, `host_id` (who posted);
- `starts_at`;
- `place` (≤ 80 characters) and `note` (≤ 280 characters);
- `cap` (null, or between 4 and 64);
- `status` (`upcoming` | `cancelled`);
- `reminded`, `created_at`, `updated_at`.

**`game_rsvps` table:**
- `game_id`, `player_id`;
- `answer` (`going` | `maybe` | `no`);
- `going_since`: set when the answer becomes `going` and kept while it stays `going`, so the order is fair;
- `updated_at`;
- primary key `(game_id, player_id)`.

**Who is in.** A game's "in" list is the first `cap` players by `going_since`; the rest are the waitlist. With no cap, everyone going is in. This is worked out wherever it's needed (SQL for alerts, a pure function in `src/domain/` for the app) and never stored, so it can't drift.

**When a game is over.** A game counts as past 6 hours after `starts_at`. After that it can't be answered or edited and it leaves the upcoming lists.

**RPCs** (security definer, membership checked, `search_path = ''`, as in M8):
- **`game_post(group, starts_at, place, note, cap)`**: hosts of the group only.
- **`game_edit(...)`**: any host of the group.
- **`game_cancel(game)`**: any host of the group.
- **`game_rsvp(game, answer)`**: members only, on an upcoming game that isn't past.

**Realtime and alerts:**
- `games` and `game_rsvps` join the Realtime publication.
- A trigger queues push events, using a new `push_events` kind `game`, for:
  - posted;
  - cancelled;
  - someone moving from waitlist to in. That can happen when an answer changes or when a host raises the limit, so the trigger compares the in-list before and after on both tables. "New game" goes to every member except the host who posted it.
- A `pg_cron` job every 5 minutes sends the 1-hour reminder, the same way `tournament_reminders` does.

**Alert switches:**
- A new "Games" switch on Me (`alert_games`, default on) covers "New game" and "Cancelled". This means `push_subscribe` gets one more parameter: the old signature is replaced, not overloaded.
- The reminder uses the existing `alert_reminder` switch.
- "You're in" is always sent while alerts are on.

### App

- **`GameStore`**, same shape as `TournamentStore`:
  - live: Supabase;
  - demo: `localStorage`.
- **Offline answers:**
  - the latest answer per game is kept in `localStorage` and sent when back online;
  - the page shows "Saved on this phone. Sends when you're online.";
  - posting, editing and cancelling need a connection and say so.
- **Pages:**
  - `/games/:id`: details, your answer buttons, Going/Waitlist/Maybe/Can't lists, and host actions;
  - "Post a game" form at `/groups/:id/games/new`;
  - Home's "Next game" card;
  - the group page's "Games" section.

  All are built from the M9 kit.
- **Join link:**
  - `/join/:code` sits outside the signed-in area;
  - with no session, the code is kept in `sessionStorage` and the player is sent to profiles; after sign-in or profile creation they land back on the join;
  - if they're already a member it just opens the group;
  - a wrong or old code says so and offers "Enter a code".

### Roulette (Part 2)

- **New actions in `rouletteActions.ts`**, each a no-op once it no longer applies:
  - `swap {court, out, in}`: only on a court with teams and no match yet, with `in` in the waiting line;
  - `move {playerId, toIndex}`: within the waiting line.

  "Sit out a round" is `move` to the end.
- **`allowed`:**
  - the organizer may do all of these;
  - a player may only `move` themselves to the end.
- **The saved session shape doesn't change.** Swap and move only reorder `courts[].teams` and `queue`.
- **Game to Roulette:** "Start Roulette" goes to Play with the game's id; the setup screen pre-ticks Going players. Opening the session follows today's rules.

## Left to the builder

- Exact copy, icons and layout within the M9 kit.
- How the invite sheet looks.
- Whether the QR code is drawn as SVG or canvas.
- Test split between unit tests (domain, stores, pages) and the Playwright screens. Every new screen gets the M9 visual and axe checks in both themes.
- Migration rollback notes, in the same style as M7/M8.

## Calls Claude made (check these)

1. Only hosts post, edit and cancel games. Any host of the group, not just the one who posted.
2. A game is "past" 6 hours after it starts.
3. A player limit can be 4 to 64.
4. The "Games" alert switch is separate. The reminder reuses the existing reminder switch.
5. Swaps happen only before a court's match starts.
6. Players can sit themselves out. Only the organizer swaps or moves others.
7. A game stores the posting phone's time zone (`tz`, for example `Asia/Manila`) so that alert text such as "Sun 7:00 pm" is right. The server doesn't know anyone's time zone otherwise.
8. Games get a "Games" tab on the group page, next to Rankings. Rankings stays the tab that opens first.
