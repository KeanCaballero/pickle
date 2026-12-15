# M10 Part 2: Roulette from a game, swap and move — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Start Roulette from a game with its Going players ticked, and give the organizer swap and move controls, plus "Sit out a round" for anyone waiting.

**Architecture:** Two new replayable actions in `src/domain/rouletteActions.ts` (`swap`, `move`), shown on the Roulette board. "Sit out a round" is sent as `remove` then `add` of yourself, because the M5 server rule refuses a non-organizer reordering the line. That keeps Part 2 free of server changes. The game page links to `/play?group=<g>&game=<id>`, and Setup pre-ticks the game's Going players (not the waitlist).

**Tech Stack:** React 19, TypeScript, Vitest + RTL, Playwright visual.

**Spec:** `docs/superpowers/specs/2026-12-15-m10-games-design.md` (section "Roulette (Part 2)", goals 8–10).

## Global Constraints

- The saved session shape doesn't change; swap and move only reorder `courts[].teams` and `queue`.
- No swapping on a started court.
- No server or migration change.
- M9 kit only (`src/ui`), 44px targets, sentence-case copy.

## Review Focus

1. A swap or move that arrives after the court started, or after the player left the line, must be a no-op (null), not a crash.
2. A move to an out-of-range index is clamped. A move to the player's own place is a no-op.
3. "Sit out a round" for the last person in line does nothing, so the button is hidden.
4. A `?game=` id from another group, or one that doesn't load, falls back to the normal empty setup.
5. Waitlisted and Maybe players are listed but not ticked.

---

### Task 1: swap and move actions

**Files:** Modify `src/domain/rouletteActions.ts`. Test `tests/unit/roulette-actions.test.ts`.

**Interfaces — Produces:**

- `RouletteAction` adds:
  - `{ type: 'swap'; court: number; out: string; in: string }`
  - `{ type: 'move'; playerId: string; toIndex: number }`
- `applyAction`:
  - **swap:** null unless the court has teams, has no match, `out` is on it, and `in` is in the queue. Otherwise `in` takes `out`'s exact slot on the team, and `out` takes `in`'s place in the queue.
  - **move:** null unless `playerId` is in the queue. `toIndex` is clamped to `[0, queue.length - 1]`; null if the player is already there.
- `allowed`: `swap` and `move` are for the organizer only.

**Steps:**

- [ ] Write the failing tests:
  - swap keeps the court's other players and puts `out` where `in` was;
  - swap is null on a started court and when `in` isn't waiting;
  - move reorders, clamps, and is null at the same index;
  - `allowed` is false for a member doing swap or move, and true for the organizer.
- [ ] Run them and watch them fail.
- [ ] Implement.
- [ ] Run them and watch them pass. Commit "feat(m10): swap and move Roulette actions".

### Task 2: board controls

**Files:** Modify `src/pages/RoulettePage.tsx`. Test `tests/unit/roulette-page.test.tsx` (new describe "Roulette controls (M10 Part 2)").

**Steps:**

- [ ] Write the failing tests:
  - the organizer sees "Swap <name>" on each player of an unstarted court. It opens the sheet "Swap <name> for…", which lists the waiting players. Tapping one puts that player on the court and the swapped-out player in the line.
  - the organizer sees "Move <name> up" and "Move <name> down" on line rows (none at the ends). Tapping one reorders the line.
  - a waiting member who is not last sees "Sit out a round". Tapping it puts them last.
  - a member sees no swap or move buttons.
  - no swap buttons on a started court.
- [ ] Run them and watch them fail. Implement. Run them and watch them pass.
- [ ] Commit "feat(m10): swap, move and sit out on the Roulette board".

### Task 3: Start Roulette from a game

**Files:**
- Modify `src/pages/GamePage.tsx` (button "Start Roulette" to `/play?group=<groupId>&game=<id>`, shown while the game isn't cancelled or over).
- Modify `src/pages/RoulettePage.tsx` (Setup reads `game` and pre-ticks the `lineup(...).going` ids that are group players, once).
- Tests: `tests/unit/game-ui.test.tsx` (the button's link) and `tests/unit/roulette-page.test.tsx` (`/play?group=g&game=x` ticks exactly the Going players; the waitlist and Maybe players are unticked).

**Steps:**

- [ ] Write the failing tests, run them and watch them fail, implement, then run them and watch them pass.
- [ ] Commit "feat(m10): start Roulette from a game".

### Task 4: close-out

- [ ] Add a docs line to `docs/ARCHITECTURE.md` under "Games (M10)".
- [ ] Run the full unit suite, `tsc`, build, test:build and the visual suite. Update the Roulette screenshots if the board changed.
- [ ] Final self-review, then push and open the PR with the `pr` skill.
