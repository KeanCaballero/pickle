# M9 Part 4: Tournaments, sign-in, landing, final checks — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish M9. This part closes audit items 36–39 and covers the rest of the spec's Part 4 (offline recovery screen, alerts guide), plus the tablet list + detail deferred from Part 3.

**Architecture:**
- **Error screen.** One new error boundary, `LoadError`, catches pages that fail to load (offline, or old files after a deploy) and shows a recovery screen instead of a blank page.
- **Screens on the kit.** Sign-in, alerts guide, tournament and landing screens move onto `src/ui` (`PageHeader`, `Button`, `List`/`ListRow`, `Chip`, `Card`, `Field`, `Segmented`, `Sheet`).
- **Tablet layout.** A `useWide()` media hook drives list + detail at ≥768px:
  - **Groups:** a nested route layout.
  - **Rankings:** a `?player=` pane on the same page.
  - **Tournaments:** standings and bracket side by side.

**Tech Stack:** React 19, React Router 7, Dexie + `useLiveQuery`, Tailwind v4 (`--pk-*` tokens), Vitest 5 + RTL, Playwright visual + axe.

**Spec:** `docs/superpowers/specs/2026-12-14-m9-ui-rework-design.md`: "Part 4 — Tournaments, sign-in, landing, final checks", plus "Navigation and layout → Tablet". The audit is `docs/design/m9-ux-audit.md`, items 36–39.

## Global Constraints

- **Tokens and colour:**
  - Use `--pk-*` tokens only.
  - Yellow (`ball`) is a fill only. It's never text, border, ring or stroke; `tests/unit/theme-tokens.test.ts` enforces this.
  - `bg-ink` is always dark.
- **Type and copy:**
  - Sentence case everywhere, with no `uppercase` and no `.toUpperCase()` on UI text.
  - `.brand-display` (condensed) is for the PICKLE wordmark and the landing hero only.
  - 13px is the smallest text, except chips at 12px. Numbers use `numeric`.
- **Tap targets and icons:** tap targets are at least 44px (`min-h-11`). Icons are lucide only; emoji are for avatars only.
- **Components:** no legacy `btn`/`btn-primary`/`btn-ghost` classes on the screens this part touches. Use `Button` from `src/ui`.
- **Don't touch:**
  - `src/domain/rating.ts` and the tournament rules in `src/domain/tournament.ts`;
  - Supabase migrations and Edge Functions;
  - `src/app/tournamentStore.ts` behaviour.
- **Machine is slow:**
  - Run Vitest as `--pool=threads --maxWorkers=1`.
  - Page tests wait up to 30s.
  - Run the full suite in the background, with output in the workspace.
- **Tablet:** the breakpoint is 768px (`md`). jsdom can't do layout, so tablet layout is proven only in the Playwright tablet projects (820×1180).

## Review Focus

1. **A failed load while online** (a deploy changed the file names) must show "Couldn't load this screen" with Reload, not the offline text, and never a blank page.
2. **Navigation after an error:** after `LoadError` has fired, moving to another tab must render that tab. The boundary resets when the path changes.
3. **Tablet Groups split with no group picked** (`/groups` at ≥768px): the right pane says "Pick a group", and it must not crash when you have no groups.
4. **Phone width under 768px:** Rankings rows still link to `/players/:id` (no `?player=`), and `/groups/:id` still shows the full-width group page.
5. **A tournament with 16 teams** (4 bracket rounds): on a phone the bracket scrolls sideways inside its own box, and the page body never scrolls sideways.

---

### Task 1: Recovery screen when a page fails to load

**Files:**
- Create: `src/components/LoadError.tsx`
- Modify: `src/app/AppShell.tsx` (wrap the `<Suspense>` around `<Routes>`), `src/app/App.tsx` (wrap the lazy `AppShell`)
- Test: `tests/unit/load-error.test.tsx`

**Interfaces:**
- Produces: `class LoadError extends Component<{ resetKey: string; onRetry?: () => void; children: ReactNode }>`
  - It catches render and lazy-import errors.
  - When `navigator.onLine === false`, it shows `PageHeader` "You're offline" and the text "Your games are saved and will sync.".
  - Otherwise it shows "Couldn't load this screen" and the text "PICKLE may have just updated."
  - Its one `Button` is "Reload", which calls `onRetry` (by default `() => location.reload()`).
  - It clears the error when `resetKey` changes. `AppShell` passes `location.pathname`.

- [ ] **Step 1: Write the failing tests**

```tsx
const Boom = lazy(() => Promise.reject(new Error('Failed to fetch dynamically imported module')))
it('offline: says your games are saved, with Reload', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const onRetry = vi.fn()
  render(<LoadError resetKey="/a" onRetry={onRetry}><Suspense fallback={null}><Boom /></Suspense></LoadError>)
  expect(await screen.findByRole('heading', { name: "You're offline" })).toBeInTheDocument()
  expect(screen.getByText('Your games are saved and will sync.')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Reload' }))
  expect(onRetry).toHaveBeenCalledOnce()
})
it('online: says the screen could not load', …)  // heading "Couldn't load this screen"
it('clears the error when resetKey changes', …)   // rerender with resetKey="/b" and a working child → child text shows
```

Silence React's expected `console.error` in these tests with a spy, and restore it afterwards.

- [ ] **Step 2: Run and see it fail.** Run `npx vitest run tests/unit/load-error.test.tsx --pool=threads --maxWorkers=1`. Expected: FAIL, because `LoadError` can't be resolved.
- [ ] **Step 3: Implement** `LoadError`, then wrap `AppShell`'s `Suspense` in `<LoadError resetKey={location.pathname}>` (via `useLocation`), and wrap the lazy `AppShell` in `App.tsx` with `resetKey="app"`.
- [ ] **Step 4: Run** the test, plus `navigation.test.tsx` and `theme-tokens.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit** as `feat(m9): recovery screen when a page fails to load — offline or after an update`.

### Task 2: Who's playing, Create profile, PIN login

**Files:**
- Modify: `src/pages/ProfilesPage.tsx`, `src/pages/CreateProfilePage.tsx`, `src/pages/LoginPage.tsx`
- Test: `tests/unit/sign-in.test.tsx` (new). Update `tests/unit/profiles*.test.tsx` and `auth*` tests if their selectors break.

**Interfaces:**
- **Consumes:** the `src/ui` `Button`, `PageHeader`, `List`/`ListRow` and `Card`.

**What changes:**
- **Who's playing:**
  - When no players are on this device and the search is empty, a `Card` appears under the search field (audit 36) with:
    - the heading "New to PICKLE?";
    - the text "PICKLE keeps score and rankings for your pickleball group.";
    - the text "Your 6-digit PIN keeps others from playing as you.";
    - the `Button` "Create a profile" → `/create-profile`.
  - When players are on the device, the card is hidden and the tiles show as now.
  - Search results become `List`/`ListRow` (avatar leading, groups as subtitle).
  - "New player" becomes `<Button variant="quiet" icon={Plus} to="/create-profile">`.
- **Create profile:**
  - A `PageHeader` (title "Create your profile", back → `/profiles`).
  - Submit becomes `Button`.
  - The avatar focus ring is checked in Task 8.
  - **Ruling:** the PIN fields keep `inputMode="numeric"`, which already brings up the phone's number keypad (spec: "a number keypad"). Two on-screen `PinPad`s on one form would push Submit off the screen.
- **Login:**
  - `PageHeader` with back "Not you?" → `/profiles`.
  - The title is the player's name. "Welcome back" becomes the status line.
  - `PinPad` is unchanged.

- [ ] **Step 1: Write failing tests:**
  - an empty device shows the heading "New to PICKLE?" and a "Create a profile" link to `/create-profile`;
  - with a seeded player, no "New to PICKLE?" heading, and that player's tile links to `/login/<id>`;
  - typing 2+ letters shows results as a `list` named "Players found";
  - `/login/<id>` has a heading with the player's name and a link "Not you?".
- [ ] **Step 2: Run and see it fail.** Run `npx vitest run tests/unit/sign-in.test.tsx --pool=threads --maxWorkers=1`. Expected: FAIL, because there's no "New to PICKLE?".
- [ ] **Step 3: Implement** the three pages as above.
- [ ] **Step 4: Run** `sign-in`, plus every test that renders `/profiles`, `/create-profile` or `/login` (find them with `grep -l "profiles\|create-profile\|/login/" tests/unit`) and `theme-tokens`. Expected: PASS.
- [ ] **Step 5: Commit** as `feat(m9): sign-in — first-run explanation, kit headers and buttons`.

### Task 3: Alerts guide wording and layout

**Files:**
- Modify: `src/pages/AlertsGuidePage.tsx`
- Test: `tests/unit/alerts-ui.test.tsx` (add a test)

**What changes:**
- The three "Profile → Turn alerts" steps become "Me → Turn alerts". The tab was renamed in Part 3.
- The page uses `PageHeader` (title "Turn alerts on", back → `/me`).
- Each device's steps sit in a `Card` with the numbered `<ol>`.

- [ ] **Step 1: Write the failing test** `it('points to the Me tab, not Profile')`:
  - render `/alerts`;
  - expect `getAllByText(/Me → Turn alerts/)` to have length ≥ 2;
  - expect `queryByText(/Profile →/)` to be null.
- [ ] **Step 2: Run and see it fail.** Expected: FAIL, because no "Me → Turn alerts" exists.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `alerts-ui` and `theme-tokens`. Expected: PASS.
- [ ] **Step 5: Commit** as `fix(m9): alerts guide points to Me, on the kit layout`.

### Task 4: A group's tournaments list and the new-tournament form

**Files:**
- Modify: `src/components/TournamentBits.tsx`, `src/pages/NewTournamentPage.tsx`
- Test: `tests/unit/tournament-ui.test.tsx` (update and add)

**What changes:**
- **`GroupTournaments`:**
  - A `List label="Tournaments"` of `ListRow`s:
    - title = name;
    - subtitle = start · settings;
    - trailing = `Chip`: "Live" `live`, "Done" `neutral`, "Upcoming" `neutral`, "Cancelled" `neutral`.
  - "New tournament" becomes `<Button icon={Plus} to=…>`.
  - The empty state becomes `EmptyState` (icon Trophy, title "No tournaments yet").
  - Champions becomes a `List label="Champions"` with a Trophy leading.
- **`NewTournamentPage`:**
  - `PageHeader` (title "New tournament", back → the group);
  - `Field`s;
  - `Segmented` for format, match format and target;
  - Submit becomes `Button`.

- [ ] **Step 1: Write failing tests:**
  - the Tournaments tab shows `list` "Tournaments", with a row whose `img` named "Live" belongs to the live tournament;
  - the new-tournament form has a `radiogroup` named "Format".
- [ ] **Step 2: Run and see it fail.** Expected: FAIL, because there's no list "Tournaments".
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `tournament-ui`, `league-pages` and `theme-tokens`. Expected: PASS. Existing tournament tests stay green, with selector updates only.
- [ ] **Step 5: Commit** as `feat(m9): tournaments list and new-tournament form on the kit`.

### Task 5: The tournament page — header, standings, bracket

**Files:**
- Modify: `src/pages/TournamentPage.tsx`
- Test: `tests/unit/tournament-ui.test.tsx`

**What changes (audit 38):**
- **Header:** `PageHeader`, with:
  - title = tournament name;
  - back "Group" → the group;
  - status "Tournament · {formatStart} · {settingsLine}";
  - a "Run by …" line under it.
- **Champions:** a `Card` with a Trophy icon and the winners' names. Ordinary type, no `.display`. `bg-ball text-ink` is allowed: a yellow fill.
- **Standings** become a `List label="Standings"` (or "Pool A", …), not a `<table>`. Each row shows:
  - rank, team, W–L (`numeric`) and +/− (`formatDelta` from `src/domain/gameLine.ts`);
  - "withdrew" as a neutral `Chip`;
  - for a coin-flip tie, a `Coins` icon with `aria-label="Placed by a coin flip"`.
- **Bracket:**
  - `<div role="region" aria-label="Bracket" tabIndex={0} className="overflow-x-auto">` holds one column per round (`w-60 shrink-0`), with the 3rd-place game last.
  - On phones it scrolls sideways inside the box.
  - At `md`, the standings and the bracket sit side by side (`md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] md:gap-6`).
- **Buttons:** all `btn` buttons become `Button` (organizer tools and sheets included). The text and actions stay the same.

- [ ] **Step 1: Write failing tests:**
  - a live round-robin tournament has no `table` role and has `list` "Standings";
  - its first row reads like `/1.*3–0.*\+/`;
  - a knockout tournament has a `region` "Bracket" with `tabIndex` 0;
  - a coin-flip row has an `img` or labelled icon "Placed by a coin flip". Build a tie with the same helpers the existing coin-flip test uses.
- [ ] **Step 2: Run and see it fail.** Expected: FAIL, because there's a `table` and no list "Standings".
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `tournament-ui`, `tournament*` domain tests and `theme-tokens`. Expected: PASS.
- [ ] **Step 5: Commit** as `feat(m9): tournament page — kit header, standings as rows, bracket that scrolls sideways`.

### Task 6: Tablet list + detail (Groups, Rankings)

**Files:**
- Create: `src/lib/useWide.ts`, `src/app/GroupsSplit.tsx`
- Modify: `src/app/AppShell.tsx` (nest `/groups` and `/groups/:id` under `GroupsSplit`), `src/pages/RankingsPage.tsx`, `src/pages/PlayersPage.tsx` (an `embedded` prop that hides its `PageHeader` title size and marks the selected row)
- Test: `tests/unit/tablet-split.test.tsx`

**Interfaces:**
- Produces `useWide(): boolean`: `matchMedia('(min-width: 768px)')`, kept current through its `change` event. It returns `false` when `matchMedia` is missing.
- Produces `GroupsSplit`:
  - on wide screens, `<div className="grid grid-cols-[20rem_minmax(0,1fr)] gap-6">` with `<PlayersPage embedded />` on the left and `<Outlet />` on the right;
  - on `/groups` with nothing picked, the right pane is `EmptyState` "Pick a group";
  - on narrow screens, only `<Outlet />` (`/groups` renders `PlayersPage`, as now).
- **Rankings when wide:**
  - rows link to `?player=<id>` (replacing the URL entry), and the page is a two-pane grid;
  - the right pane is `<PlayerOverview key={id} playerId={id} self={id === me} />` under the player's name as an h2;
  - with no `?player`, the right pane shows the top-ranked player;
  - when narrow, rows link to `/players/:id`, as now.
- **Ruling, tournaments:** "a group's tournaments as list + detail" is covered by the tournament page itself on tablet: Task 5 puts standings and bracket side by side. A third pane inside the Groups split would leave about 200px per pane at 820px. *Cost if wrong:* on tablet you go back to the group to switch tournaments.

- [ ] **Step 1: Write failing tests.** Stub `window.matchMedia` to return `matches: true` or `false`.
  - **Wide, `/groups/<id>`:**
    - `list` "Your groups" is visible;
    - the group's heading "Sunday Crew" is visible;
    - the group's row has `aria-current="page"`.
  - **Wide, `/groups`:** "Pick a group" shows.
  - **Wide, `/rankings`:** the top player's heading shows in the right pane, and clicking "Jay" shows heading "Jay" with the URL search `?player=<jay>`.
  - **Narrow, `/rankings`:** Jay's row links to `/players/<jay>`.
- [ ] **Step 2: Run and see it fail.** Expected: FAIL, because `useWide` doesn't exist.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `tablet-split`, `league-pages`, `rankings-row`, `rankings-overall`, `navigation` and `theme-tokens`. Expected: PASS.
- [ ] **Step 5: Commit** as `feat(m9): tablet list + detail for Groups and Rankings`.

### Task 7: Landing page and demo banner on the tokens

**Files:**
- Modify: `src/pages/LandingPage.tsx`, `src/pages/landing/HeroArt.tsx`, `src/components/DemoBanner.tsx`
- Test: `tests/unit/landing.test.tsx` (new)

**What changes (audit 39):**
- **Nav and step titles:** sentence case. Drop `uppercase` and `s.title.toUpperCase()`. Team names in the feature cards become "Kean + Mariel".
- **Buttons:** every `btn` becomes `Button` ("Get started" `to="/profiles"`; "See how it works" as `variant="quiet"` with `href="#how"` — `Button` has no `href` yet: add one (renders an `<a>`) and test it in `ui-kit`).
- **Colours:** replace old colour aliases (`court`, `chalk`, `pickle`, `paddle`) with `page`, `text`, `win` and `live`. The page must read well in both themes.
- **Hero:** `.brand-display` stays, as the spec's one brand moment.
- **Demo banner:** `bg-paddle text-ink` (a fixed orange, not theme-aware) becomes a calm `bg-raised text-text` strip with a `TriangleAlert` icon. The text is unchanged.

- [ ] **Step 1: Write failing tests:**
  - render `/`;
  - no element has class `uppercase`;
  - the "Get started" links go to `/profiles`;
  - the nav link text is "Features" (not "FEATURES" in the source);
  - `DemoBanner` doesn't have class `bg-paddle`.
- [ ] **Step 2: Run and see it fail.** Expected: FAIL, because the nav has `uppercase`.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `landing`, `ui-kit` and `theme-tokens`. Expected: PASS.
- [ ] **Step 5: Commit** as `feat(m9): landing and demo banner on the app's tokens, sentence case, both themes`.

### Task 8: Screens, layout checks, audit, review, PR

**Files:**
- Modify: `tests/visual/seed.ts` (`seedTournament(page, groupId): Promise<string>` — creates a started 8-team knockout tournament with some results, through `demoTournaments` in the page, as `otherPlayer` does in `screens.spec.ts`), `tests/visual/screens.spec.ts`, `docs/design/m9-ux-audit.md`

**What changes:**
- **New `SCREENS`:**
  - `profiles-empty`: no seed. It needs a `seed: false` flag on the entry.
  - `create-profile`, `login` (Kean), `tournament`, `alerts`, `landing` (`/`).
  - `groups-split`: tablet only, `/groups/<g>`.
- **New `CHECKS`, run before each screenshot:**
  - **every screen:** `document.documentElement.scrollWidth <= innerWidth` (no page-level sideways scroll);
  - **`create-profile`:** press Tab until an avatar radio is focused, then read `getComputedStyle` of its sibling span. `outline-style` must not be `none`, and `outline-width` must be ≥ 2px (audit 37). Run this on `main` first. If it already passes, ledger "audit 37 verified, check added" instead of a fix. If it fails, fix the cause in `CreateProfilePage` before going on.
  - **`tournament`:** the region "Bracket" has `scrollWidth > clientWidth` on phone (it scrolls inside), and the page doesn't (the rule above).
  - **`groups-split` on tablet:** the list "Your groups" and the group heading are both in view.
  - **`profiles-empty`:** "New to PICKLE?" is in view without scrolling.

- [ ] **Step 1:** Add the seed, screens and checks. Run `npm run visual`. Expected: the only failures are new or changed screenshots; every check passes.
- [ ] **Step 2:** Run `npm run visual:update`, then look at every new or changed PNG. Delete and rewrite any baseline under the diff threshold that should have changed.
- [ ] **Step 3:** Run the full checks:
  - the full Vitest suite, in the background, into the workspace;
  - `npm run typecheck`, `npm run build` and `npm run test:build`.

  Expected: all green.
- [ ] **Step 4:** Tick audit items 36–39, each with a "*Fixed in Part 4:*" line. Under "Checks that passed", add: "No page scrolls sideways at 390px or 820px (checked on every screen)".
- [ ] **Step 5: Commit** as `test(m9): Part 4 close-out — screens, layout checks, audit 36–39 ticked`.
- [ ] **Step 6: Final review and PR:**
  - **Review:** run it from the review package (self-review, no subagents) and record the outcome in the ledger.
  - **Push and open the PR:** use the `pr` skill. Blast radius: "Sign-in, Tournaments, Landing, tablet".
  - **Include in the PR:** the rulings, the deferred minors and a real-device checklist:
    1. a fresh phone shows "New to PICKLE?";
    2. the Tab key shows a ring on the avatar picker;
    3. a tournament bracket swipes sideways;
    4. a tablet shows Groups and Rankings side by side;
    5. airplane mode, then open a page not visited yet → "You're offline";
    6. the landing page in light and dark.
  - **After opening:** run `ccd_pr get_status` and offer Auto-fix.
