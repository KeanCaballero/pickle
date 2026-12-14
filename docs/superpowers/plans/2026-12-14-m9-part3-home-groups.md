# M9 Part 3: Home, History, Groups, Rankings, Me Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild Home, History (`/matches`), Groups, a group's page, Rankings, Me and other players' pages on the M9 kit, closing audit items 22–35.

**Architecture:**
- **Shared data and wording.** One hook, `useMyGames`, supplies "my finished games" with their PickleRank change. One pure formatter, `gameLine`, writes every game from your side. Home and History both use the pair.
- **Shared profile.** A new `PlayerOverview` holds the profile body. `/players/:id` uses it, and `/me` uses it plus a settings list.
- **Screens.** Each screen is rebuilt from `src/ui` (`PageHeader`, `List`/`ListRow`, `Stat`, `Tabs`, `Segmented`, `Chip`, `Sheet`, `Button`).

**Tech Stack:** React 19, React Router 7, Dexie + `useLiveQuery`, Tailwind v4 (`--pk-*` tokens), Vitest 5 + RTL, Playwright visual + axe.

**Spec:** `docs/superpowers/specs/2026-12-14-m9-ui-rework-design.md` (section "Part 3 — Home, Groups, Rankings, Me"). The audit is `docs/design/m9-ux-audit.md`, items 22–35.

## Global Constraints

- **Tokens and colour:**
  - Use `--pk-*` tokens only.
  - Yellow (`ball`) is a fill only. It's never text, border, ring or stroke; `tests/unit/theme-tokens.test.ts` enforces this.
  - `bg-court` is light in light mode, and `bg-ink` is always dark.
- **Type and copy:** sentence case everywhere, with no uppercase UI text. 13px is the smallest text, except chips at 12px. Numbers use `numeric` (tabular).
- **Tap targets:** at least 44px (`min-h-11`).
- **Icons:** lucide only, with emoji only for avatars.
- **Components:** screens use `src/ui` components plus screen-specific layout.
- **Rating code:**
  - `src/domain/rating.ts` is not touched; it must stay byte-identical to `supabase/functions/_shared/rating.ts`.
  - No rating maths changes.
  - No sync, schema or Edge Function changes.
- **Test commands (busy machine):**
  - Vitest runs as `npx vitest run <files> --pool=threads --maxWorkers=1`.
  - Page tests use 20s `findBy` waits and a 60s timeout per `describe`, as in Part 2.
  - Visual: `npm run visual` / `npm run visual:update` (port 5175, demo mode, fixed clock 2026-12-14 09:00 +08:00).
- **Commits:** end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Grep a copy string in `tests/` before changing it.

## Rulings made in this plan (check these)

1. **One source for every +/−.**
   - Each game's PickleRank change is its overall delta. It comes from `usePlayerGames(me).items` (local mode fills it from this device, live mode from the server), merged by match id onto my games read from Dexie.
   - The games list itself comes from Dexie, so it works offline and shows games that haven't synced yet. A game with no known delta shows none.
   - The match page keeps its group-league numbers from Part 2. Only Home, History and profile rows use the overall delta.
2. **Row wording** follows the spec, not the audit:
   - Doubles win: `Beat Sam & Jay · with Mariel · 11–9 · +15`.
   - Loss: `Lost to Sam & Jay · with Mariel · 9–11 · −12`. Your score always comes first.
   - Singles has no "with" part. An unknown delta is left out.
3. **`/matches` is "Your games".**
   - It lists only games you played: finished games filtered and searched, plus your live games at the top as cards.
   - Games you only scored stay findable in the group's Matches tab.
4. **New match (audit 22)** is the `PageHeader` action on Home: a primary 44px pill, "New match", linking to `/play`. Playwright proves it's in view at 390×844.
5. **Date ranges** are in local time:
   - "This week" starts Monday 00:00.
   - "This month" starts on the 1st at 00:00.
   - "Custom" has From and To dates, both inclusive.
   - "All" is the default.
6. **`/players/<my id>` redirects to `/me`**, so your own profile has one home.
7. **Report a problem** opens `https://github.com/KeanCaballero/pickle/issues/new` in a new tab, with no player data in the URL. It's not a mailto, because Kean's email stays private. *Kean should confirm this destination.*
8. **Install app:**
   - Android/Chrome: captures `beforeinstallprompt` and the row calls `prompt()`.
   - Otherwise (iPhone): the row links to `/alerts`, which already holds the add-to-home-screen steps.
   - Hidden when `matchMedia('(display-mode: standalone)')` matches.
9. **Tablet list + detail** (Groups and Rankings side by side at ≥768px, from the spec's Navigation section) is **out of this part**. It moves to Part 4's final pass, because it needs nested routes and would double this PR. *Kean should confirm.*
10. **Kept on Home:** `GroupChoiceSheet`, `FindGroupCard`, `LiveSessionCard` and `TournamentCards`, as they are. Best partner and rival move from Home to Me (the spec puts them on Me).
11. **Invite is a sheet.** The `GroupCodeCard` content moves into a `Sheet` opened by an "Invite" header action. After a host resets the code, the new code shows inside that same sheet, which opens itself.

## Review Focus

- **A player with no games:**
  - Home shows the empty state and New match.
  - Me shows "Play 5 games to unlock your stats" and no charts.
  - History shows "No games yet" and a link to Play.
  - Nothing crashes on `undefined` rating or rank.
- **A game from a group you left:** the row still renders, with the group shown as "Former group".
- **Filters that match nothing:** History shows "No games match" and a "Clear filters" button that resets everything to All.
- **Long names:** a 30-character name on Rankings and History rows truncates on one line. The record and form strip never wrap (Playwright, at 375px).
- **Offline or live mode with no server answer yet:** rows show without a delta rather than "+0", and the PickleRank tile shows "—".

---

### Task 1: Game line, `useMyGames`, `HistoryRow` from your side

**Files:**
- Create: `src/domain/gameLine.ts`, `src/app/myGames.ts`
- Modify: `src/components/HistoryRow.tsx`
- Test: `tests/unit/game-line.test.ts`; update `tests/unit/league-pages.test.tsx` (the Home and player-page rows that assert `vs mark \+ jay`)

**Interfaces:**
- Produces:
  - `gameLine(item: HistoryItem, pid: string, nameOf: (id: string) => string): { won: boolean; title: string; partner: string | null; score: string; delta: number | null }`.
    - `title` is `"Beat A & B"` or `"Lost to A & B"`.
    - `partner` is `"with X"`, or `null` in singles.
    - `score` is `"mine–theirs"` with an en dash.
    - Opponents and partners are in roster `position` order, joined with `" & "`.
  - `formatDelta(d: number): string` gives `+15` or `−12` (U+2212).
  - `useMyGames(): HistoryItem[] | undefined`: my completed games with a winner, from Dexie, newest `finished_at` first. `groupName` is `''` when the group isn't on this device. `delta` is merged from `usePlayerGames(playerId)?.items` by match id, otherwise `null`.
  - `HistoryRow` keeps its props `{ item, pid, nameOf, linked, tournament? }`. Its single line reads `title · partner · group`, and the trailing column has the score with the delta under it.

- [ ] **Step 1: Write the failing test** `tests/unit/game-line.test.ts` with these cases:
  - **Doubles win:** `{ won: true, title: 'Beat Sam & Jay', partner: 'with Mariel', score: '11–9', delta: 15 }`.
  - **Doubles loss, viewer on side B,** match `score_a 11, score_b 9`: `score === '9–11'`, `title === 'Lost to Mark & Ana'`.
  - **Singles:** `partner === null`.
  - **Unknown delta:** `delta: null`.
  - **`formatDelta`:** `formatDelta(15) === '+15'`, `formatDelta(-12) === '−12'`, `formatDelta(0) === '+0'`.
- [ ] **Step 2: Run it and watch it fail**
  Run `npx vitest run tests/unit/game-line.test.ts --pool=threads --maxWorkers=1`.
  Expected: FAIL, because the module isn't found.
- [ ] **Step 3: Implement `gameLine` and `formatDelta`** in `src/domain/gameLine.ts`.
- [ ] **Step 4: Run it and watch it pass.** Expected: PASS (5 tests).
- [ ] **Step 5: Update the `league-pages` assertions first, and watch them fail**
  - Home recent: `getByText(/beat mark & jay/i)` instead of `vs mark \+ jay` (both Home tests).
  - Run `npx vitest run tests/unit/league-pages.test.tsx --pool=threads --maxWorkers=1`. Expected: those 2 fail.
- [ ] **Step 6: Implement `useMyGames` and the new `HistoryRow`**
  - Move Home's `recent` query into `useMyGames`, without `.slice`.
  - The row keeps the Trophy icon for tournament games, and keeps "Former group" for `groupName === ''`.
  - A W/L `Chip` leads the row, labelled `Won` / `Lost`.
- [ ] **Step 7: Run the tests and watch them pass**
  `npx vitest run tests/unit/game-line.test.ts tests/unit/league-pages.test.tsx tests/unit/theme-tokens.test.ts --pool=threads --maxWorkers=1` → all pass.
- [ ] **Step 8: Commit:** `feat(m9): every game written from your side — Beat Sam & Jay · with Mariel · 11–9 · +15`

### Task 2: Home

**Files:**
- Create: `src/components/LiveGameCard.tsx`
- Modify: `src/pages/HomePage.tsx`
- Test: rewrite `tests/unit/home.test.tsx`; update the Home tests in `tests/unit/league-pages.test.tsx` and the Home empty-state wait in `tests/unit/scoring-flow.test.tsx`

**Interfaces:**
- Consumes: `useMyGames`, `HistoryRow`, `formatDelta` (Task 1).
- Produces: `LiveGameCard({ match, roster, players, me })`.
  - A `Card` with names on each side, the live score, and a Live/Paused `Chip`.
  - It has one `Button`: "Resume scoring" (`/matches/:id/score`) when `match.scorer_id === me`, otherwise "Watch" (`/matches/:id`).
  - Task 3 reuses it.

**Layout, top to bottom:**
- `PageHeader` with the title `Good morning, Kean`, a `status` slot holding the date (`Monday, December 14`), and the action `New match`.
- `GroupChoiceSheet`, `FindGroupCard`, `LiveSessionCard`s and `TournamentCards`, unchanged.
- Your live games as `LiveGameCard`s.
- A 3-column `Stat` row:
  - **PickleRank:** the value is the rating. The sub is the last change (`formatDelta` of the newest game with a delta), or `—`.
  - **Rank:** `#2`, with the sub `of 12`, or `—`.
  - **Win rate:** `75%`, with the sub `4 games`.
  - The whole row is a link to `/rankings`, labelled "Overall PickleRank".
- "Recent games": up to 5 `HistoryRow`s. The heading has an "All games" link to `/matches`, with `min-h-11`.
- "Your groups" as a `List` of `ListRow`s. Each row: group name, subtitle `#2 · 5 members`, chevron.
- **Empty state (no games):**
  - the `EmptyState` "Your first game is waiting." with the action "Start a game" → `/play`;
  - the stat row is hidden.

- [ ] **Step 1: Write the failing tests** in `tests/unit/home.test.tsx`, keeping the existing seed:
  - **Stat tiles:**
    - `getByRole('link', { name: /overall pickleRank/i })` contains `75%`, `4 games`, and Kean's PickleRank.
    - Work out the expected PickleRank in the test from the seeded games with `computeRatings`; don't hard-code a number.
  - **Header action:** `getByRole('link', { name: 'New match' })` has `href` `/play` and comes before the stat row in document order.
  - **Live game, scorer:** a live game Kean scores shows a `Resume scoring` link to `/matches/<id>/score`.
  - **Live game, viewer:** the same game viewed as Mariel shows `Watch`.
  - **Recent games:** the section has 4 rows. The first reads `/lost to mark & jay/i`, and `All games` links to `/matches`.
  - **No partner on Home:** `queryByText(/best partner/i)` is null. That coverage moves to Me in Task 7.
- [ ] **Step 2: Run the tests and watch them fail**
  Run `npx vitest run tests/unit/home.test.tsx --pool=threads --maxWorkers=1`. Expected: FAIL.
- [ ] **Step 3: Update the other tests**
  - `league-pages` Home tests:
    - the overall link name is now `/overall pickleRank/i` and contains `1016`;
    - the "Your groups" `List` row for Crew has `href /groups/<gid>` and the text `#2`;
    - the heading is now `/recent games/i`.
  - Grep `scoring-flow.test.tsx` for the Home empty-state text and point it at `Your first game is waiting.`
- [ ] **Step 4: Implement `LiveGameCard` and the Home layout above.**
- [ ] **Step 5: Run the tests and watch them pass**
  `npx vitest run tests/unit/home.test.tsx tests/unit/league-pages.test.tsx tests/unit/scoring-flow.test.tsx tests/unit/theme-tokens.test.ts --pool=threads --maxWorkers=1` → all pass.
- [ ] **Step 6: Commit:** `feat(m9): Home — New match up top, live game with Resume scoring or Watch, stat tiles, recent games from your side`

### Task 3: History (`/matches`) with search, filters and dates

**Files:**
- Create: `src/domain/historyFilter.ts`
- Modify: `src/pages/MatchesPage.tsx`
- Test: `tests/unit/history-filter.test.ts`, `tests/unit/history-page.test.tsx`

**Interfaces:**
- Consumes: `useMyGames`, `HistoryRow`, `LiveGameCard`.
- Produces:
  - `type Range = 'all' | 'week' | 'month' | 'custom'`.
  - `interface HistoryFilters { query: string; groupId: string; format: 'all' | MatchFormat; result: 'all' | 'won' | 'lost'; range: Range; from: string; to: string }`. `from` and `to` are `YYYY-MM-DD`, or `''`.
  - `const NO_FILTERS: HistoryFilters`.
  - `filterHistory(items: HistoryItem[], pid: string, f: HistoryFilters, now: Date): HistoryItem[]`. `query` matches any other player's `display_name` in the roster, case-insensitive and trimmed.
  - `isFiltered(f: HistoryFilters): boolean`.

**Page layout:**
- `PageHeader` "Your games" with a back link to Me (`/me`).
- Your live games as `LiveGameCard`s.
- A search `Field` "Search by player".
- `Segmented` "Result" (All / Won / Lost).
- A "Filters" row of two `select`s:
  - Group: "All groups", then each group name from the items.
  - Format: All / Singles / Doubles.
- `Segmented` "Dates" (All / This week / This month / Custom). Custom reveals two date `Field`s, "From" and "To".
- A count line: `12 games`.
- A compact `List` of `HistoryRow`s.
- **Empty states:**
  - no games: "No games yet", with "Start a game" → `/play`;
  - filtered to nothing: "No games match", with "Clear filters".

- [ ] **Step 1: Write the failing test** `tests/unit/history-filter.test.ts`
  - Fixture: 6 items across 2 groups, both formats, wins and losses, on 2026-12-14, 2026-12-08, 2026-12-01 and 2026-11-20. `now = new Date(2026, 11, 14, 12)`, a Monday.
  - **Search:** query `'  MARK '` returns only games with Mark.
  - **Result:** `result 'lost'` returns only losses from `pid`'s side.
  - **This week:** `range 'week'` returns only 2026-12-14 (the week starts Monday 2026-12-14 00:00 local).
  - **This month:** `range 'month'` returns 12-14, 12-08 and 12-01.
  - **Custom:** `from '2026-12-01'`, `to '2026-12-08'` is inclusive and returns 12-08 and 12-01.
  - **Combined:** group, format and result together intersect.
  - **`isFiltered`:** `isFiltered(NO_FILTERS) === false`.
- [ ] **Step 2: Run it and watch it fail.** Expected: module not found.
- [ ] **Step 3: Implement `filterHistory` and `isFiltered`.**
- [ ] **Step 4: Run it and watch it pass** (7 tests).
- [ ] **Step 5: Write the failing page test** `tests/unit/history-page.test.tsx`, seeded like `home.test.tsx`:
  - At `/matches`, `findAllByRole('listitem')` within `List` "Your games" has length 4.
  - Typing `zed` in "Search by player" shows `No games match`. Clicking `Clear filters` brings back 4 rows and empties the search box.
  - Choosing Result `Lost` leaves 1 row, reading `/lost to mark & jay/i`.
  - The `Dates` radiogroup has 4 radios. Choosing `Custom` shows `From` and `To` date inputs.
- [ ] **Step 6: Run it and watch it fail.**
- [ ] **Step 7: Implement the page.** Then grep the e2e specs for `/matches` and the `History` heading, and update any selector that changed. Don't run e2e (no live backend).
- [ ] **Step 8: Run the tests and watch them pass**
  `npx vitest run tests/unit/history-filter.test.ts tests/unit/history-page.test.tsx tests/unit/theme-tokens.test.ts --pool=threads --maxWorkers=1`.
- [ ] **Step 9: Commit:** `feat(m9): Your games — your side first, search by player, result/group/format filters and date ranges`

### Task 4: Groups list and a group's page

**Files:**
- Modify: `src/pages/PlayersPage.tsx`, `src/pages/GroupPage.tsx`, `src/app/groups.tsx`
- Test: update `tests/unit/league-pages.test.tsx` (Groups list, Group page), `tests/unit/group-duos.test.tsx`

**Interfaces:**
- Consumes: `timeAgo(iso, now?)` from `src/app/overallHooks.ts`.
- Produces: `GroupCodeCard` gains an optional `code?: string | null` prop (an already-known code skips the "Show group code" step) and drops its outer card styling when placed in a sheet. The `className` prop defaults to today's styling.

**Groups list:**
- `PageHeader` "Groups", with the action "Join or start" opening the existing sheet.
- A `List` of `ListRow`s, each with:
  - **title:** group name;
  - **subtitle:** `Last game 2 days ago · 5 members · You host`, or `No games yet · 5 members` when none have finished;
  - a chevron.
- "Last game" is the newest `finished_at` among that group's completed matches.

**Group page:**
- `PageHeader` with the group name, a back link to Groups, and the action `Invite` (quiet `Button` with a `UserPlus` icon) opening a `Sheet` titled "Invite players", containing `GroupCodeCard`.
- The member and match count line stays.
- The Best duo yellow card at the top is removed. The Best duos list stays in the Rankings tab, under the board.
- `Tabs` (the `src/ui` component, `idPrefix="group"`) for Rankings, Matches, Tournaments and Members. The active panel is wrapped in `<div role="tabpanel" id="group-panel-<id>" aria-labelledby="group-<id>">`.
- After a host resets the code, the Invite sheet opens showing the new code, with the line "The old code no longer works."

- [ ] **Step 1: Update the tests first, and watch them fail**
  - **Groups list:** the Crew row link contains `/no games yet · 5 members · you host/i`. After `playDoubles()`, it contains `/last game .* · 5 members/i`.
  - **Group page:**
    - `getByRole('button', { name: 'Invite' })` opens the dialog `Invite players`, which contains `Show group code`;
    - `queryByRole('heading', { name: 'Best duo' })` is null above the tabs;
    - `getByRole('tabpanel')` exists;
    - all 4 tabs are present.
  - **Best duos:** `group-duos.test.tsx` still finds the "Best duos" list inside the Rankings tabpanel.
  - Run `npx vitest run tests/unit/league-pages.test.tsx tests/unit/group-duos.test.tsx --pool=threads --maxWorkers=1`. Expected: the new assertions fail.
- [ ] **Step 2: Implement the Groups list, the group page and `GroupCodeCard`'s `code` prop.**
- [ ] **Step 3: Run the same tests plus `theme-tokens`, and watch them pass.**
- [ ] **Step 4: Commit:** `feat(m9): Groups list shows last game; group page with Invite sheet, scrolling tabs, duos inside Rankings`

### Task 5: Rankings rows that never wrap

**Files:**
- Create: `src/ui/FormStrip.tsx`, exported from `src/ui/index.ts`
- Modify: `src/pages/RankingsPage.tsx` (`RankRow`, and the top tabs use `src/ui` `Tabs`)
- Test: `tests/unit/rankings-row.test.tsx`

**Interfaces:**
- Produces: `FormStrip({ form }: { form: Result[] })`.
  - Up to 5 dots, 10px each, newest first: `bg-win` for a win, `bg-line` for a loss.
  - `role="img"` with `aria-label="Last 5: won, won, lost, won, won"` (as many results as given).
  - Nothing renders for an empty form.
- `RankRow` keeps its props.

**Row layout:** a single-line grid `[rank 1.75rem][avatar][name (truncate)][record + FormStrip, nowrap][rating]`.
- Below 400px, the record and strip sit under the name on one non-wrapping line.
- Your row gets a neutral `Chip` "You" after the name, plus `bg-raised`.
- Rank 1 keeps its `bg-ball text-ink` fill.

- [ ] **Step 1: Write the failing test** `tests/unit/rankings-row.test.tsx`, rendering `RankRow` in a `MemoryRouter`:
  - `form ['W','W','L','W','W','L']` → `getByRole('img', { name: 'Last 5: won, won, lost, won, won' })` (capped at 5).
  - `me: true` → `getByText('You')`.
  - The record `6–2` is one text node: `getByText('6–2')`.
  - Empty form → no `img` with a name starting "Last".
- [ ] **Step 2: Run it and watch it fail.**
- [ ] **Step 3: Implement `FormStrip` and the new `RankRow`.** Then fix any `league-pages` or `rankings-overall` assertion on the old `Form` chips (grep `/Recent form/`).
- [ ] **Step 4: Run the tests and watch them pass**
  `npx vitest run tests/unit/rankings-row.test.tsx tests/unit/league-pages.test.tsx tests/unit/rankings-overall.test.tsx tests/unit/theme-tokens.test.ts --pool=threads --maxWorkers=1`.
- [ ] **Step 5: Commit:** `feat(m9): Rankings rows on one line — record, 5-game form strip, your row marked`

### Task 6: One profile body; player page charts and months

**Files:**
- Create: `src/components/PlayerOverview.tsx`
- Modify: `src/pages/PlayerProfilePage.tsx`, `src/components/PlayerStats.tsx`, `src/components/LineChart.tsx`, `src/app/AppShell.tsx` (the `/players/<me>` redirect)
- Test: update `tests/unit/player-stats.test.tsx`; create `tests/unit/line-chart.test.tsx`

**Interfaces:**
- Produces: `PlayerOverview({ playerId, self }: { playerId: string; self: boolean })`. In order:
  1. **Rank card** (`Card`): avatar, name, `#3 overall`, the PickleRank value, ChampionBadge.
  2. **Stat tiles:** W–L, Win rate, Streak, plus `FormStrip`.
  3. **"You vs X" card,** only when `!self` and you've met.
  4. **Groups** `List`.
  5. **`PlayerStats`.**
  6. **Match history:**
     - when `self`: the 5 most recent rows and an "All games" link to `/matches`;
     - otherwise: the full list with "Load more".
  7. **Best partners and Rivals** as `List`s, titled "Best partner" and "Rival" (top one each) when `self`, or "Best partners" and "Rivals" (full lists) otherwise.
- `PlayerProfilePage` becomes `PageHeader` (back link to Rankings, title = name) + `<PlayerOverview self={false} />`. When `id === me`, it renders `<Navigate to="/me" replace />`.
- `LineChart` keeps its props:
  - It renders HTML (not SVG text, because the SVG stretches) y-axis labels: the formatted `hi` at top left and `lo` at bottom left.
  - Under the chart it shows `First game` on the left and `Latest` on the right.
  - The legend becomes a swatch and name per series, plus one summary line per series: `Now 1032 · +32 since first game`. For `min`/`max` charts it's `Now 60%`.
- `PlayerStats`:
  - The format filter becomes `Segmented` "Format" (44px).
  - `Months` hides rows with `games === 0`, and shows "No games in the last 6 months." when none are left. `monthly()` is unchanged.

- [ ] **Step 1: Write the failing tests**
  - **`line-chart.test.tsx`:**
    - series `[1000, 1016, 1032]` → `getByText('1032')` and `getByText('1000')` as axis labels, plus `getByText('First game')`, `getByText('Latest')` and `getByText(/now 1032 · \+32 since first game/i)`;
    - the debug-style `name: a → b` text is gone: `queryByText(/→/)` is null.
  - **`player-stats.test.tsx`:**
    - "filter by format" now uses `getByRole('radiogroup', { name: 'Format' })`;
    - its radios are `min-h-11` (assert the class), and the Monthly table has no row whose Games cell is `0`.
  - **Redirect:** in `league-pages`, visiting `/players/<Kean id>` while signed in as Kean shows the Me page's `Appearance` heading (it exists today).
  - Run `npx vitest run tests/unit/line-chart.test.tsx tests/unit/player-stats.test.tsx --pool=threads --maxWorkers=1`. Expected: FAIL.
- [ ] **Step 2: Implement** `LineChart`, `PlayerStats`, `PlayerOverview`, the slimmer `PlayerProfilePage` and the redirect.
- [ ] **Step 3: Run the tests and watch them pass**
  `npx vitest run tests/unit/line-chart.test.tsx tests/unit/player-stats.test.tsx tests/unit/league-pages.test.tsx tests/unit/theme-tokens.test.ts --pool=threads --maxWorkers=1`. The player-page tests in `league-pages` must still find the `Groups` and `Rivals` headings and "You vs".
- [ ] **Step 4: Commit:** `feat(m9): one profile layout; charts with axis values and a plain legend; empty months hidden; 44px format filter`

### Task 7: Me

**Files:**
- Create: `src/lib/install.ts`
- Modify: `src/pages/ProfilePage.tsx`, `src/components/AlertsSettings.tsx`, `src/main.tsx` (start listening for the install prompt)
- Test: `tests/unit/me-page.test.tsx`; update `tests/unit/play-device.test.tsx` (Me switch: longer wait) and `tests/unit/alerts-ui.test.tsx` if it asserts the link styling

**Interfaces:**
- Consumes: `PlayerOverview` (Task 6).
- Produces from `src/lib/install.ts`:
  - `listenForInstall(): void` stores the `beforeinstallprompt` event, calling `preventDefault`.
  - `useInstall(): { installed: boolean; canPrompt: boolean; prompt: () => Promise<void> }`. `installed` comes from `matchMedia('(display-mode: standalone)').matches`.

**Me layout:**
- `PageHeader` "Me".
- `<PlayerOverview playerId={me} self />`.
- **"Settings":**
  - `AlertsSettings` under the heading "Turn alerts". The "How alerts work" link becomes a `min-h-11 inline-flex items-center` link.
  - Appearance `Segmented`.
  - Vibration (only when `canVibrate()`).
- **A `List` "More":**
  - "Your games" → `/matches`;
  - "Install app" (hidden when installed): a button calling `prompt()` when `canPrompt`, otherwise a link to `/alerts`;
  - "Report a problem" → an `<a>` to `https://github.com/KeanCaballero/pickle/issues/new` with `target="_blank" rel="noreferrer"`;
  - "Admin" (only `useIsAdmin()`) → `/admin`, a plain row with a `ShieldCheck` icon;
  - "Switch player": a row that runs `turnOffAlerts`, then `auth.signOut`, then `signOut`, then `navigate('/profiles', { replace: true })`.
- "Playing since December 2026" stays as small muted text under the overview.

- [ ] **Step 1: Write the failing test** `tests/unit/me-page.test.tsx`, seeded like `home.test.tsx` (Kean 3–1 with Mariel):
  - **Best partner and rival** (moved from `home.test`): at `/me`, the "Best partner" list contains `Mariel` with `3–0`, and the "Rival" list contains `Mark` or `Jay`.
  - **Your games:** the `More` list has the link `Your games` → `/matches`.
  - **Report a problem:** it has an `href` starting `https://github.com/KeanCaballero/pickle/issues/new` and contains no `?`.
  - **Admin row for non-admins:** `queryByRole('link', { name: /admin/i })` is null. Also, no element with the `btn-primary` class contains the text "Admin".
  - **Install app:**
    - with `matchMedia` stubbed so standalone matches, `queryByText('Install app')` is null;
    - unstubbed, `Install app` links to `/alerts`.
  - **How alerts work:** the link has the class `min-h-11`.
- [ ] **Step 2: Run it and watch it fail.**
- [ ] **Step 3: Implement** `install.ts`, the new Me page and the `AlertsSettings` link. Then raise the Me wait in `play-device.test.tsx` to 20s.
- [ ] **Step 4: Run the tests and watch them pass**
  `npx vitest run tests/unit/me-page.test.tsx tests/unit/play-device.test.tsx tests/unit/alerts-ui.test.tsx tests/unit/home.test.tsx tests/unit/theme-tokens.test.ts --pool=threads --maxWorkers=1`.
- [ ] **Step 5: Commit:** `feat(m9): Me — your PickleRank, stats and partners, settings grouped, Admin as a quiet row`

### Task 8: Screens, layout checks, audit, PR

**Files:**
- Modify: `tests/visual/screens.spec.ts`, `tests/visual/seed.ts` (only if a screen needs data), `docs/design/m9-ux-audit.md`, and the baselines under `tests/visual/__screens__/`

**Steps:**

- [ ] **Step 1: Add the screens and the layout checks**
  - Add `['history', () => '/matches']` and `['player', (g) => \`/players/<Mark's id>\`]` to `SCREENS`. Use the seeded id the same way `group` gets its id.
  - Add layout assertions, run on every phone and tablet project, *before* the screenshot:
    - **audit 22:** on home, `getByRole('link', { name: 'New match' })` `toBeInViewport({ ratio: 1 })`;
    - **audit 28:** on group, each of the 4 tabs, once scrolled into view, has a bounding box fully inside the viewport width (not clipped);
    - **audit 29:** on rankings, for the first 3 rows, the record's and the form strip's bounding boxes have equal `y` (± 2px), and each row's height is under 80px;
    - **audits 34 and 35:** on me, every `a, button, [role=radio], [role=tab]` that's visible has a height of at least 43.5px. Exclude inline text links inside paragraphs, if any, by checking only the listed roles plus `ListRow` links.
- [ ] **Step 2: Run the checks and look at the result**
  Run `npm run visual`. Expected:
  - the new layout checks pass;
  - screenshot diffs only on home, groups, rankings, me and group;
  - history and player have no baseline yet.
  - If a layout check fails, fix the screen (it's a real defect) and re-run.
- [ ] **Step 3: Update the baselines and look at them**
  Run `npm run visual:update`, then open the phone-light and phone-dark PNGs for each changed screen and check them. Expected: all pass, and axe finds no serious or critical issues.
- [ ] **Step 4: Run the full checks**
  - `npx vitest run --pool=threads --maxWorkers=1 > <workspace>/full.txt 2>&1`, then read the tail;
  - `npm run typecheck`; `npm run build`; `npm run test:build`.
  - Expected: everything green. A worker that didn't start because of load is re-run on its own and noted.
- [ ] **Step 5: Tick the audit:** mark items 22–35 ✅ in `docs/design/m9-ux-audit.md`, each with a "Fixed in Part 3:" line.
- [ ] **Step 6: Commit and push**
  - Commit: `test(m9): Part 3 close-out — layout checks, new baselines, audit 22–35 ticked`.
  - Push `feat/m9-home-groups`.
  - Open the PR with the `pr` skill body: Summary (component tree diff), Evidence (before → after per test, layout checks, baseline links), Merge Danger (two-way, blast radius "Home, History, Groups, Rankings, Me"), the rulings above, and the real-phone checklist:
    1. Home: New match visible without scrolling, and the live game says Resume scoring.
    2. Your games: search a friend's name, then filter Lost and This month.
    3. A group: Invite opens the code sheet, and all four tabs reach by swiping.
    4. Rankings: no row wraps.
    5. Me: stats and charts show, and Report a problem opens GitHub.
    6. Android: Install app shows the install prompt.
