# M8 — Tournament mode (design)

Decided with Kean on 2026-12-05 in two question rounds after M7 shipped.

## Decided

- **Formats:** round robin; single elimination; pools → bracket (round robin
  pools of 4–5, top N advance: 1, 2 or 3, default 2). Double elimination later.
- **Teams:** fixed for the whole tournament. Doubles: sign up as a pair, or
  sign up alone and the organizer taps Auto-pair (random or balanced by
  PickleRank). Singles supported. 4–32 teams.
- **Who:** a tournament belongs to one group. Any member creates one; the
  creator runs it (set up, start, fix results, hand over). Members join.
- **When:** date and start time; sign-ups open until the start. A "Starts in
  30 minutes" alert to everyone signed up; "Head to Court" alerts during play.
- **Rankings:** tournament games are normal games: they count for PickleRank
  and group ratings, and show a 🏆 tag in match history.
- **Games:** one game per match; 11 or 15 points (win by 2) for the whole
  tournament.
- **Courts:** the organizer sets how many; the app calls the next match to
  each free court.
- **Seeding:** by PickleRank (pair average); the organizer can reorder before
  the start. Bracket: 1 plays the lowest seed; byes go to the top seeds.
  Pools are filled in snake order so top seeds are spread.
- **Round robin order:** wins, head-to-head among the tied teams, point
  difference, points scored, then a coin flip by the app (shown).
- **Pools → bracket:** pool winners seeded above runners-up; teams from the
  same pool kept apart in the first round where possible.
- **3rd place match:** off by default, optional.
- **Scores:** whoever is on court scores (or enters the final score), as now.
- **Withdrawals:** before the start, teams leave and late sign-ups join. After
  the start, the organizer marks a team withdrawn: its remaining round robin
  games count as target–0 losses; in a bracket the opponent advances.
  Forfeits create no game, so they don't change PickleRank.
- **Order:** pool / round robin games go in rounds (circle method); a team
  never plays twice in a row while another team waits; the bracket starts
  once every pool game is done.
- **Where:** a Tournaments section on each group page (upcoming, live, past)
  and a Champions list; the Home card shows a live or upcoming tournament.
  No new bottom tab.
- **Watching:** everyone in the group sees the live standings or bracket with
  live scores.
- **Champions:** 🏆 badge with a count on the profile.

## Builder's calls (mine)

- **Fixing a finished game.** A finished game can't be edited (event log on
  the phone, `completed` rows on the server), which keeps PickleRank
  trustworthy. So: a game in progress is fixed the usual way (the organizer
  can take over scoring and correct it). A finished game gets a **tournament
  result** set by the organizer: standings and the bracket use it, PickleRank
  keeps the game as it was played. If the fix changes who advances, the later
  bracket games that depended on it are cleared from the tournament (after a
  warning); games already played stay in everyone's history.
- **Storage:** one `tournaments` row per tournament (state as JSON plus a
  version), like the Roulette board. Members join and leave through RPCs that
  only touch their own entry; everything else is the organizer's, checked
  server-side. Organizer actions need a connection; scoring works offline.
- **Fixtures are worked out, not stored.** The pure engine derives every game,
  standings and the bracket from the settings, teams, pools and results; the
  state stores only which game was called to which court (with its match id
  and teams), results set by the organizer, and withdrawals.
- **Calling matches** happens on the organizer's phone while the tournament
  page is open there (it creates the games, as Roulette's Start does).
- **Alerts:** "Head to Court" uses the existing court alert type; the
  30-minute reminder is a new checkbox, "Tournament reminders". Reminders run
  from a pg_cron job every 5 minutes.
- **Seeding by drag** becomes up/down buttons (works with a keyboard and a
  screen reader).
