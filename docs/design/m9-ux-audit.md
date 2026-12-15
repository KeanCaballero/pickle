# M9 UI/UX audit (2026-12-14)

Every current screen checked in demo mode on a phone (375×812), in phone
landscape (812×375) and on a tablet (820×1180), with sample data (6 players,
14 games, 1 live game). Each problem says which M9 part fixes it:
**P1** design system, themes and tabs · **P2** Play · **P3** Home, Groups,
Rankings, Me · **P4** Tournaments, sign-in, landing, final checks.
Nothing on this list is still open when M9 ends.

## Whole app

1. ✅ **Blank screen while a page loads.** Opening a screen for the first time shows an empty dark page for up to a second (seen on Who's playing). Needs a placeholder in the shape of the page. — P1
   *Fixed in Part 1:* Grey placeholder blocks while a page or the app loads; the tabs stay put.
2. ✅ **No light theme.** Dark only, hard to read in outdoor sun. — P1
   *Fixed in Part 1:* Light palette on the same tokens; Me → Appearance (System, Light, Dark), saved per device.
3. ✅ **Header can sit under the iPhone notch.** Only the tab bar, sheets and toasts respect the safe areas; page headers don't. — P1
   *Fixed in Part 1:* The page column, app placeholder and score screen pad for the notch (`safe-area-inset-top`).
4. ✅ **Big shouted headings take up the top third of every screen** ("GOOD MORNING, KEAN.", "MATCHES", "GROUPS", "RANKINGS", "PICKLE ROULETTE"). The useful content and the main button get pushed below the fold. — P1
   *Fixed in Part 1:* Page titles are 30px sentence case in one row; Home's greeting is one line.
5. ✅ **The "Saved on this device" pill is in every header** and doesn't say anything useful. It should show sync state only when it matters: offline, N changes waiting, or last synced. — P1
   *Fixed in Part 1:* Replaced by a sync indicator that stays quiet unless something is offline, waiting, paused or just synced.
6. ✅ **Emoji used as controls and labels** (🏆, 🪙, 🔔, the W/L chips). — P1
   *Fixed in Part 1:* Trophy and coin icons replace 🏆 and 🪙; W/L are real chips with spoken labels. A test blocks emoji in app labels.
7. ✅ **Text too small to read:** the W/L form chips and the records under names are under 12px (30 such pieces on Rankings and the group page). — P1
   *Fixed in Part 1:* 12px floor across the app (a test enforces it); chips are 22px tall.
8. ✅ **No shared components.** Cards, rows, tabs, toggles and buttons are each styled per page, so sizes, corners and spacing drift from screen to screen. — P1
   *Fixed in Part 1:* Shared kit in `src/ui` (Button, Card, List rows, Segmented, Tabs, Chip, PageHeader, Field, EmptyState, skeletons).
9. ✅ **Tablet is a stretched phone.** Everything is one column across 820px, with the empty half of the screen unused (Home, Rankings, Groups). — P1 (rail), then each part for its screens
   *Fixed in Part 1:* Left tab rail from 768px with a 720px column. Per-screen tablet layouts follow in Parts 2–4.
10. ✅ **No screen transitions or feedback motion.** Pages swap instantly, and scores change without any tick. — P1, P2
   *Fixed in Part 1:* Page changes cross-fade (180ms, off with reduced motion); buttons and rows press in. Score ticks come in Part 2.
11. ✅ **Uppercase everywhere** (names, buttons, headings). It's hard to scan and reads as shouting. Keep it for the display font only. — P1
   *Fixed in Part 1:* Sentence case everywhere; the condensed caps stay only on the PICKLE wordmark and the landing hero.

## Play

12. ✅ **The scoreboard breaks in landscape.** Team B is pushed off the screen and you have to scroll mid-rally. — P2
   *Fixed in Part 2:* The score screen switches to two sides next to each other in landscape, with tools in a slim top bar; nothing scrolls (checked at 844×390 in the screenshot run).
13. ✅ **The screen can switch off while scoring.** It isn't kept awake. — P2
   *Fixed in Part 2:* The score screen holds a screen Wake Lock and asks again when the app comes back to the front.
14. ✅ **The score card gives no visible reaction to a tap.** The number changes a moment later with no press state, so people tap twice. — P2
   *Fixed in Part 2:* Each side flashes a ring and presses in on tap, before the point is written; the number still ticks up.
15. ✅ **"Team A / Team B" labels** instead of the players' names and colors. — P2
   *Fixed in Part 2:* Sides show the players' names; the status, rally buttons, correct-score sheet and match page all use names.
16. ✅ **The finish button reads "FINISH (AFTER GAME ENDS)"** and sits greyed out. It should appear only when the game is over, as the main action. — P2
   *Fixed in Part 2:* There's no Finish button during the game. When it ends, a game-over card shows the result and Save result (focused), plus Undo last point.
17. ✅ **Roulette: Spin is below the fold** on a phone, with no hint why it's disabled (nobody picked). It needs a fixed bottom bar: "Spin · 4 picked". — P2
   *Fixed in Part 2:* Spin sits in the bottom action bar as "Spin · 4 picked", with the reason ("Pick at least 4 players") while it's disabled.
18. ✅ **Roulette: "Play to 11 / 15 / 21" wraps onto a separate line** under the Courts stepper. — P2
   *Fixed in Part 2:* Play to is its own full-width 11 / 15 / 21 control.
19. ✅ **Roulette: 4 stacked control blocks** (Who's here, doubles/singles, random/balanced, courts/points). A first-timer can't see what to do first. — P2
   *Fixed in Part 2:* Setup is two cards: Who's here, then Game (format, teams, courts, play to), with Spin at the bottom.
20. ✅ **There's no PickleRank +/− after a game.** You only see it later, in history. — P2
   *Fixed in Part 2:* The game-over card shows each player's PickleRank change in the group ("1000 → 1016") and "you pass Mark for #1" before saving.
21. ✅ **No vibration setting.** It always vibrates where the phone supports it, and the setting must not show on iPhone. — P2
   *Fixed in Part 2:* Me → Vibration has a switch, shown only on phones that can vibrate (not iPhone). It's on by default.

## Home, Matches, Groups, Rankings, Me

22. ✅ **Home: the "New match" button is far below the fold** (after the greeting, live card, rank card and stats). — P3
   *Fixed in Part 3:* New match is the header action on Home, checked in view at 390×844 in the screenshot run.
23. ✅ **Home: the live match card has no "Resume scoring" / "Watch" button.** It's not clear the card can be tapped. — P3
   *Fixed in Part 3:* A live game you're in shows a card with **Resume scoring** (if you score it) or **Watch**.
24. ✅ **History: unclear whose side you were on.** "MARK + SAM / KEAN + ANA · L · 11–8" shows the winner's score first, with your team sometimes on the second line. It should always be your team first: "You & Ana lost 8–11". — P3
   *Fixed in Part 3:* Every game is written from your side, your score first: "Beat Sam & Jay · with Mariel · 11–9 · +15".
25. ✅ **History: no search, filter or date range.** Cards are tall, so only 4 fit on screen. — P3
   *Fixed in Part 3:* Your games has search by player, Won/Lost, group, format and dates (All, Week, Month, Custom), with compact rows.
26. ✅ **Groups list: one card, then empty space.** No last activity and no next game. — P3
   *Fixed in Part 3:* Each group row shows when its last game was, its members and whether you host. (Next game comes with scheduling in M10.)
27. ✅ **Group page: Invite and Best duo cards sit above the rankings** for every visit. Regulars scroll past them every time; they should be smaller and placed lower. — P3
   *Fixed in Part 3:* Invite is a header button opening a sheet with the code; Best duos sit under the rankings inside the Rankings tab.
28. ✅ **Group page tabs are cramped.** "Members" touches the edge at 375px. — P3
   *Fixed in Part 3:* The group tabs scroll sideways and none is cut off (checked in the screenshot run).
29. ✅ **Rankings: the record wraps** ("6–" on one line, "2" on the next) next to the form chips. — P3
   *Fixed in Part 3:* A ranking row keeps the record and a 5-game form strip on one line (checked in the screenshot run).
30. ✅ **The Profile tab shows nothing about your own game.** Only the avatar, alerts, Admin and Switch player. Your stats live on a different page (/players/you). — P3
   *Fixed in Part 3:* Me shows your PickleRank card, record, stats and charts, recent games, best partner and rival.
31. ✅ **Profile: Admin is the main (filled) button.** An admin tool shouldn't be the most prominent action. — P3
   *Fixed in Part 3:* Admin is a plain row in Me's More list, shown only to the admin.
32. ✅ **Player page: the charts have no axis labels or values**, and the legend reads like debug text. — P3
   *Fixed in Part 3:* Charts label the value axis and the game axis; the legend reads "Now 1063 · +79 since first game".
33. ✅ **Player page: the month table lists empty months as rows of dashes.** — P3
   *Fixed in Part 3:* Months with no games are hidden.
34. ✅ **Player page: the All/Singles/Doubles filter is 40px tall** (under the 44px minimum). — P3
   *Fixed in Part 3:* The All/Singles/Doubles filter is the 44px Segmented control.
35. ✅ **"How alerts work" and Home's "All" link are 20px-tall tap targets.** — P3
   *Fixed in Part 3:* How alerts work and Home's All games are 44px tall; every control on Me is checked at 44px or more in the screenshot run.

## Tournaments, sign-in, landing

36. ✅ **Who's playing: the search field and a "New player" button sit over an empty screen** on first run, with no explanation of what PICKLE is or what a PIN is for. — P4
   *Fixed in Part 4:* A fresh device shows a "New to PICKLE?" card: what PICKLE does, what the 6-digit PIN is for, and Create a profile. Players already on the device still show as tiles.
37. ✅ **Create profile: the avatar grid's radio inputs have no visible focus state.** Keyboard users can't see where they are. — P4
   *Fixed in Part 4:* The avatar picker's focus ring is checked in the screenshot run (Tab into the grid; the outline must be at least 2px).
38. ✅ **Tournament pages: emoji medals and the coin, plain tables**, and the bracket doesn't fit a phone width. — P4
   *Fixed in Part 4:* Tournament pages use icons and the kit: standings are rows, not a table; the bracket scrolls sideways inside its own box on phones and sits beside the standings on tablets.
39. ✅ **The landing page's demo banner and hero use their own styles**, which don't match the app. — P4
   *Fixed in Part 4:* The landing page and demo banner use the app's tokens and buttons in both themes, in sentence case; the condensed capitals stay only on the hero headline, the wordmark and big numbers.

## Checks that passed

- No screen scrolls sideways as a whole at 390px or 820px (checked on every screen in the screenshot run).
- No sideways scrolling on any screen at 375px.
- Every text box is at least 16px, so the iPhone doesn't zoom in.
- The viewport is set for the notch (`viewport-fit=cover`), and the tab bar respects the home bar.
