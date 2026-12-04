# PickleRank

PickleRank is an Elo rating. It is **never stored**: every device recomputes it by
replaying all completed matches, ordered by `finished_at` and then match id.
Code: `src/domain/rating.ts` · Tests: `tests/unit/rating.test.ts`.

## Formula

| Term | Value |
| --- | --- |
| Starting rating | 1000 |
| K | 32 |
| Team rating | average of the team's players' current ratings |
| Expected score | `E = 1 / (1 + 10^((opponent − team) / 400))` |
| Result | 1 for a win, 0 for a loss |
| Change per player | `round(K × (result − E))` |

- Rounding happens at every match, half away from zero, so the winners' gain always equals the losers' loss.
- Singles and doubles feed the same rating; in doubles both partners get the team's change.
- A match that syncs late is replayed at the point it was played, so later changes shift to stay consistent.

## Worked example

Four new players, all at 1000.

**Match 1 — Kean + Alex beat Mark + Jay (doubles).**
Both teams average 1000 → E = 0.5 → change = 32 × (1 − 0.5) = **+16** / **−16**.
Kean 1016 · Alex 1016 · Mark 984 · Jay 984.

**Match 2 — Kean + Mark beat Alex + Jay.**
Kean + Mark average (1016 + 984) / 2 = 1000; Alex + Jay average (1016 + 984) / 2 = 1000 → **±16**.
Kean 1032 · Mark 1000 · Alex 1000 · Jay 968.

**Match 3 — Kean beats Jay (singles).**
E(Kean) = 1 / (1 + 10^((968 − 1032)/400)) = 1 / (1 + 10^−0.16) ≈ 0.5911.
Kean: 32 × (1 − 0.5911) = 13.08 → **+13**. Jay: 32 × (0 − 0.4089) = −13.08 → **−13**.

| Player | Rating |
| --- | --- |
| Kean | 1045 |
| Alex | 1000 |
| Mark | 1000 |
| Jay | 955 |
