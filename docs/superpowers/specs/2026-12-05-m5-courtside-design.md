# M5 — Courtside (design)

Decided with Kean on 2026-12-05 in a question round after M4 shipped.

## Why

PICKLE is for one friend group first, with room to spread to friends of
friends. M5 makes a session nicer on court: hear the score, see your game
from Home, and close a rule gap before more people use it.

Order after M5: analytics (M6), notifications (M7), tournaments (later).

## 1. Score announcer

- The scoring phone speaks the score through its own audio output, so a
  paired Bluetooth speaker announces it. Browser text-to-speech
  (`speechSynthesis`); no library, no server.
- **Off by default.** A speaker toggle on the scoring screen; each phone
  remembers it (localStorage).
- **What it says** (standard calls, English, the phone's default voice):
  - after a rally: the score call, "4, 2, 1" (doubles) or "4, 2" (singles);
  - "Side out." before the call when the serve passes to the other team;
  - "Game point." after the call when the server's next point wins;
  - the game: "Game. Kean and Mark win, 11 to 7." (singles: "Kean wins");
  - after Undo or Correct: "Correction." then the right call.
- Only the phone that's scoring talks. Watchers' phones stay quiet.
- Turning it on says "Announcer on" (also unlocks speech on iPhone, which
  needs a tap first).

## 2. Home live session cards

- One card per group of yours with an active Roulette session; nothing when
  there are none.
- Each card: group name, the courts with their live score (or "Head over"
  when not started), your spot ("You're on Court 2" / "You're #3 in line" /
  "Not playing today"), and one tap to open that group's board.

## 3. Roulette rules on the server

`roulette_save` also refuses, for anyone but the organizer:
- a change to who is on the courts other than through a court they play on
  starting or finishing — in practice: re-shuffle;
- adding or removing anyone but themselves.

Approach: compare the old and new `state.session` inside `roulette_save`.
A non-organizer save may only (a) add or remove the caller in the line /
leaving list, or (b) change courts the caller is on. Anything else raises
42501 (the app already maps that to "denied").

## Not in M5

Push notifications, court names, analytics, tournaments.

## Builder's calls (mine)

- Speaker toggle sits in the scoring header next to the status pill.
- Server check is a per-court and per-list diff in SQL, not a replay of the
  actions.
