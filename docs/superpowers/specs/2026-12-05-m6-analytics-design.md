# M6 — Player analytics (design)

Decided with Kean on 2026-12-05 in two question rounds after M5 shipped.

## Where and who

- A **Stats** section on every player's profile, after the record tiles and
  groups and before Match history (my call: a long paged history would bury
  it). No new tab in the bottom bar.
- Visible to whoever can see the profile (every player), like rankings.
- Unlocks after **5 finished games**; before that: "Play N more games to
  unlock your stats".

## Filters

- **Group:** All groups (default) or one of the player's groups.
- **Format:** All (default), Singles, Doubles. PickleRank is one rating for
  both, so the chart stays one line.

## What it shows

1. **Rating chart**: rating after each game, in game order (not dates).
   - All groups: the overall PickleRank.
   - One group: the rating within that group, worked out from that group's
     matches on this device. If this phone isn't in that group, it shows the
     overall line and says so.
2. **Win-rate trend**: win rate over the last 10 games, as a second line.
3. **Records**: longest win streak; best month ever (highest win rate, 5+
   games). The monthly table highlights the best of its 6 months.
4. **Monthly**: the last 6 months, one row each: games, W–L, win rate,
   rating change; the best month highlighted.
5. **Compare with…**: pick any player. Shows their record against each other,
   their record as partners, and both rating lines on one chart.

## Group page

- **Best duos**: pairs with 3+ games together in the group, ranked by win rate.

## Builder's calls (mine)

- Charts are plain SVG drawn by the app; no chart library.
- Analytics loads the player's full history page by page (30 at a time).
  Offline it uses what was loaded last.
- Monthly and records use the phone's local time zone.
- The rating after each game is worked out over all the player's games in
  scope, anchored on their current rating, then the filtered games' points are
  shown. (Summing only the filtered games' changes gives ratings that never
  existed.)
- Games without a known rating change count as 0.
