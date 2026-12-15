# M14 Double elimination and deeper analytics: design

The user said "proceed so we can done this asap", so I made the design calls myself. They're listed below.

## Double elimination

- **A new tournament format, "Double elimination":** lose twice and you're out.
- **Brackets:** a winners bracket, a losers bracket and a grand final. If the
  losers-bracket team wins the grand final, both teams have one loss, so they
  play a second game.
- **Losers bracket:**
  - Round 1 pairs the first-round losers.
  - After that, rounds alternate: one takes the teams dropping from the next
    winners round, in reverse order to make early rematches rarer, and the
    next pairs the survivors.
- **Byes:** top seeds get byes as in single elimination. A game against a bye
  goes straight through and isn't listed.
- **No 3rd place match.** The losers final decides 3rd, so the option is hidden.
- **Withdrawals:** remaining games are lost by forfeit, as in the other formats.
- **Game calling:** the court caller treats it like any other bracket. Lowest
  round first, then the teams that have played less.
- **No server change.** The format is stored in the tournament's JSON, and
  `tournament_create` doesn't check it.

## Deeper analytics (Stats → Breakdown)

The breakdown uses the same Group and Format filters as the rest of Stats.

| Stat | Rule |
|---|---|
| Close games | W–L in games decided by 2 points or fewer |
| Average margin | Points for minus against per game, to one decimal |
| Singles / Doubles | W–L and win rate for each |
| Best partners | Up to 3, each with at least 3 games together. Best win rate first, then most games. |
| Toughest opponent | Beat you most, and more often than you beat them. At least 3 games. |
| Favourite opponent | You beat them most, and more often than they beat you. At least 3 games. |

## Not in M14

- Rivalry pages and share cards.
- An in-app inbox.
