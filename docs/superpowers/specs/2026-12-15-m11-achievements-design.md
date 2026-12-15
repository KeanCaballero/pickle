# M11 — Achievements (design)

## Why

The M9 Me mockup has an Achievements row: badges for milestones a group cares about (first win, a streak, 100 games). It gives casual players something to chase beyond PickleRank. Kean asked to plan it and proceed without a question round, so the calls below are Claude's; they're listed at the end to check.

## Goals

1. An **Achievements** section on Me and on every player page, showing up to 4 earned badges (newest first). If nothing is earned yet, it shows the first locked ones dimmed. It also shows "N of 11" and a "See all" button.
2. **See all** opens a sheet listing every badge with its description, plus either "Earned <date>" or progress ("3/5").
3. The 11 badges:

| id | Title | Earned when |
|---|---|---|
| `first-win` | First win | 1 win |
| `games-10` | 10 games | 10 finished games |
| `games-50` | 50 games | 50 finished games |
| `games-100` | 100 games | 100 finished games |
| `wins-10` | 10 wins | 10 wins |
| `wins-50` | 50 wins | 50 wins |
| `streak-5` | 5 in a row | 5 straight wins |
| `shutout` | Shutout | a win where the other side scored 0 |
| `nail-biter` | Nail-biter | a win by exactly 2 points |
| `partner-5` | Perfect partner | 5 wins with the same partner (doubles) |
| `mixer` | Mixer | doubles with 10 different partners |

## Non-goals

- No alerts, feed posts or toasts when a badge is earned. Those belong to the feed (M12–M13).
- No server table: badges are worked out from match history on the phone.
- No tournament or rating badges. They need data the history page doesn't carry.

## Anti-goals

- **A badge that disappears.** Badges come from finished games, which aren't deleted. A partial history (offline, later pages missing) shows "Some games aren't loaded yet" rather than quietly showing less.

## Approaches

| Approach | Trade-off |
|---|---|
| **A · Worked out on the phone from history** ✅ | No migration. Always matches the history, and works for any player's page. Costs one pass over the games. |
| B · Server table filled by a trigger | Can alert, but it needs a migration, a backfill and RLS, and the feed isn't here yet. Dropped. |

## How it works

- `src/domain/achievements.ts` (pure):
  - `achievements(matches, playerId): Badge[]` replays finished games in finish order (then id), so `earnedAt` is the `finished_at` of the game that reached the goal;
  - `BADGES` holds the table above.
- The input is each match's id, finished_at, winner, score_a, score_b and its teams. That's the same `ProfileMatch` plus the scores.
- `src/components/Achievements.tsx`: a section using `usePlayerGames(playerId).items`, with the M9 badge tile (icon + title, dimmed when locked) and a `Sheet` for "See all".
- `PlayerOverview` shows the section after the rank card and record, before Groups.

## Left to the builder

The icons (lucide), the tile styling within the M9 kit, and the test split.

## Calls Claude made (check these)

1. The 11 badges and their thresholds above.
2. Earned badges are shown newest first; if none are earned, the section shows locked ones dimmed.
3. No celebration or alert on earning one (that's the feed's job).
4. Badges show on other players' pages too, not only Me.
