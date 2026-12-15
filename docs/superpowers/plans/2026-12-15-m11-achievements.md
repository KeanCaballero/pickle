# M11 Achievements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Show 11 badges, worked out from match history, on Me and on player pages.

**Architecture:** A pure domain module (`src/domain/achievements.ts`) replays a player's finished games. A component (`src/components/Achievements.tsx`) renders the section and the "See all" sheet inside `PlayerOverview`.

**Tech Stack:** React 19, TypeScript, Vitest + RTL, Playwright visual.

**Spec:** `docs/superpowers/specs/2026-12-15-m11-achievements-design.md`

## Global Constraints

- No server change.
- M9 kit only.
- 44px targets.
- Sentence-case copy.

## Review Focus

1. Games arriving out of order: `earnedAt` must still be the game that reached the goal in finish order.
2. Unfinished matches (no winner) are ignored.
3. Singles games don't count toward the partner badges.
4. A streak broken by a loss resets.
5. A partial history shows the "Some games aren't loaded yet" note.

---

### Task 1: achievements domain

**Files:** Create `src/domain/achievements.ts`. Test `tests/unit/achievements.test.ts`.

**Produces:**

- `interface AchievementMatch { id: string; finished_at: string; winner: TeamId | null; score_a: number; score_b: number; teams: Teams }`
- `interface Badge { id: string; title: string; description: string; goal: number; progress: number; earnedAt: string | null }`
- `BADGES`
- `achievements(matches: readonly AchievementMatch[], playerId: string): Badge[]`, returned in `BADGES` order with progress capped at the goal.

**Steps:**

- [ ] Write the failing tests:
  - first win and the game and win counts with earnedAt;
  - out-of-order input;
  - streak resets after a loss;
  - shutout and nail-biter;
  - partner-5 counts only doubles wins with the same partner;
  - mixer counts distinct partners;
  - unfinished matches are ignored.
- [ ] Run them and watch them fail. Implement. Run them and watch them pass. Commit.

### Task 2: Achievements section

**Files:**
- Create `src/components/Achievements.tsx`.
- Modify `src/components/PlayerOverview.tsx`.
- Modify `tests/unit/kit-only.test.ts` if it lists components.
- Test `tests/unit/achievements-ui.test.tsx`.

**Steps:**

- [ ] Write the failing tests:
  - the section "Achievements" shows "N of 11" and up to 4 earned tiles, newest first;
  - "See all" opens a dialog "Achievements" listing all 11, with "Earned …" or "3/10";
  - with no games, the locked tiles show.
- [ ] Run them and watch them fail. Implement. Run them and watch them pass. Commit.

### Task 3: close-out

- [ ] Add a docs section in `docs/ARCHITECTURE.md`.
- [ ] Update the visual screenshots (Me and the player page change).
- [ ] Run the full unit suite, tsc, build, test:build and visual.
- [ ] Push and open the PR.
