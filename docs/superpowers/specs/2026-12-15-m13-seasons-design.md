# M13 Seasons: design

## Why

A group that has played for months ends up with a ranking that barely moves.
Newer players can't catch up, and nothing feels at stake. With seasons, the
group ranking starts fresh every few months, so each stretch of play has a
winner and there's a reason to keep playing.

## What it does

- **Group rankings are seasonal.** A group's Rankings tab (on the group page,
  and the group tabs on the Rankings page) opens on **This season**.
  - Everyone starts the season at 1000.
  - Only matches finished in the season count.
- **A season picker** sits above the board, with three kinds of choice:
  - This season (with its dates).
  - All time (today's board, unchanged).
  - Each past season the group played in, newest first.
- **Past seasons** list under the current season's board: the season's dates
  and its champion. Tapping one opens that season's final standings, with the
  champion card on top.
- **Champion:** the top of the final standings among players with at least
  **5** matches in that season. If no one played 5, the season has no
  champion ("No champion: no one played 5 matches").
- **Overall stays all-time,** labelled "All-time PickleRank across every group".

## Calls I made (the user said "go plan and proceed")

| Call | Why | Cost if wrong |
|---|---|---|
| Seasons are calendar quarters (Jan–Mar, Apr–Jun, Jul–Sep, Oct–Dec) | Every phone agrees without a server table or a host action | A host can't start or end a season early. That would need a table and a migration later. |
| Worked out on the phone from the group's matches; no server change | Group boards are already built on the phone and work offline. The Overall board is computed on the server, and the phone only has your groups' matches. | Overall has no seasons. Adding them would mean changing the recompute-ratings function. |
| Season edges use the phone's local time | The group plays in one timezone. With UTC, a 7am New Year's Day match in the Philippines would count in the old season. | Phones in different timezones could disagree about a match played within hours of midnight on a season edge. |
| Champion needs 5 matches in the season | Otherwise one lucky win could make you champion | A small group that plays rarely gets no champion. |
| Ties: higher rating first, then name (the same order as today) | Keeps one rule everywhere | None worth noting. |
| The season choice is kept on screen, not in the address | `?player=` links on tablets don't have to carry it | Refreshing the page goes back to This season. |
| All-time PickleRank is unchanged everywhere else (player pages, match changes, achievements, previews) | Seasons are a view of the group, not a new rating | None worth noting. |
| The board says "Season PickleRank" on season views | On tablets the player panel beside it shows the all-time number | None worth noting. |

## Not in M13

- Host-set season dates or names.
- Seasons on the Overall board.
- A season-champion item in the Activity feed, or a badge for it. Both are
  possible follow-ups.

## Empty states

- **This season, no matches yet:** "No matches this season yet. It runs Oct 1 –
  Dec 31, and everyone starts at 1000." Includes a Start a match button.
- **No past seasons:** the Past seasons section is hidden.

## Built from

- `src/domain/seasons.ts`, with no React:
  - season ids like `2026-Q4`.
  - `seasonOf(iso)`, `seasonStart(id)`, `seasonEnd(id)`, `seasonLabel(id)`.
  - `CHAMPION_MIN_MATCHES = 5`.
  - `seasonChampion(ranked)`.
- `src/app/league.ts`:
  - `buildGroupSeasons(players, matches, roster, members, now)` returns the
    current season's GroupLeague and the past seasons, each with its league and
    champion.
  - The hook `useGroupSeasons(groupId)`.
  - `buildLeague` and `rating.ts` are unchanged. `rating.ts` must stay identical
    to the Edge Function copy.
- `GroupBoard` gets the picker, the season note, the champion card and the
  Past seasons list.
