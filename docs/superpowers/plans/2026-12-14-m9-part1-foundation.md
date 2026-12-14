# M9 Part 1 — Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give every PICKLE screen the direction-B foundation, so Parts 2–4 only restyle screens:
- light and dark themes;
- tokens and the `src/ui/` component set;
- the new tabs and the tablet rail;
- the sync indicator;
- skeleton loading;
- icons instead of emoji in the app's controls and labels.

Fixes audit items 1–11.

**Architecture:**
- **Theme:** colors become CSS variables switched by `data-theme` on `<html>`.
- **Class names:** the existing Tailwind color names are remapped onto the variables, and a one-off codemod fixes the few class pairs whose meaning changes in light mode, so no screen breaks.
- **Components:** new pieces live in `src/ui/`. The layout, the routes and the status pill are replaced in place.

**Tech Stack:** React 19, React Router 7.18 (`viewTransition` on links), Tailwind v4 `@theme`, Vitest + RTL, Playwright 1.65, `@axe-core/playwright` (new dev dependency, test-only).

**Spec:** `docs/superpowers/specs/2026-12-14-m9-ui-rework-design.md` (approved 2026-12-14). Audit: `docs/design/m9-ux-audit.md`. Look reference: `docs/design/m9-directions.html` (direction B).

## Global Constraints

- **No new runtime dependencies.** No shadcn, Radix or Framer Motion. `@axe-core/playwright` is a dev dependency only.
- **CSP:** `script-src 'self'`, so there are no inline scripts. The theme is applied in `src/main.tsx` before the first render.
- **Tokens** (dark / light):

  | Token | Dark | Light |
  |---|---|---|
  | page | `#111311` | `#f3f5f0` |
  | surface | `#1b1e1b` | `#ffffff` |
  | raised | `#232723` | `#e9ede4` |
  | line | `#2c302c` | `#d7ddd0` |
  | text | `#f4f1e8` | `#111311` |
  | muted | `#a3a89f` | `#545c4f` |
  | accent | `#cff26b` | `#2f6b1a` |
  | win | `#5dae3b` | `#2f7d1c` |
  | live | `#ff7a2f` | `#b8400b` |
  | fault | `#ff5a4f` | `#c42b20` |

  Fixed in both themes: ball `#cff26b`, ink `#111311`, pickle fill `#5dae3b`, paddle fill `#ff7a2f`.
- **Shape:** 22px card corners, 14px small-control corners, pill buttons, 20px screen padding.
- **Type:** Archivo `wdth` 100, sentence case. Condensed `wdth` 62 only for the PICKLE wordmark and the landing hero. `tabular-nums` on all numbers. Nothing below 12px.
- **Motion:** 150–250ms, `cubic-bezier(.2,.8,.2,1)`, press state `scale(.985)`, all off under `prefers-reduced-motion`.
- **Touch and layout:** tap targets ≥ 44×44px. Text inputs ≥ 16px. Content clear of the notch and home bar (`env(safe-area-inset-*)`).
- **Tablet:** the rail and side-by-side panes start at `md` (768px).
- **Theme storage:** localStorage key `pickle.theme`, values `'system' | 'light' | 'dark'`, default `'system'`.
- **Tests:** existing behaviour assertions stay. Copy and role names may change, with the change named in the commit. Full suite green after every task: `npm test` and `npm run typecheck`.
- **Commits** end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Light theme with bright fills.** Any `bg-ball` / `bg-paddle` / `bg-pickle` element must keep dark `ink` text in light mode. → Task 1's guard test.
2. **Theme switch while the phone changes system theme.** With pref `system`, flipping the OS setting updates the app live. With `light` or `dark`, it doesn't. → Task 2's test.
3. **Old bookmarked URLs** (`/profile`, `/players`, `/matches/new`, `/matches/new/pick`) still land on the right screen, keeping the query string. → Task 5's test.
4. **Sync indicator in edge states.** Signed-out-on-server (`auth`), sync error, and offline with zero pending must each say something true, never "Synced". → Task 6's tests.
5. **A slow lazy chunk.** The tab bar stays visible while a page loads, so only the content area shows a skeleton. → Task 7's test.

---

### Task 1: Theme tokens, light palette and the class codemod

**Files:**
- Modify: `src/index.css` (the `@theme` block; new `:root` / `[data-theme=light]` variables)
- Create: `scripts/codemods/m9-tokens.mjs` (one-off, kept for reference)
- Modify: every `src/**/*.tsx` the codemod touches
- Test: `tests/unit/theme-tokens.test.ts`

**Interfaces:**
- Produces these Tailwind color names, all `var()`-backed:
  - theme-aware: `page`, `surface`, `raised`, `line`, `text`, `muted`, `accent`, `win`, `live`, `fault`;
  - fixed: `ball`, `ink`, `pickle`, `paddle`;
  - legacy aliases: `court` → page, `chalk` → text.
- Later tasks use `bg-page text-text`, `text-accent`, `bg-ball text-ink`.

- [ ] **Step 1: Write the failing guard test** `tests/unit/theme-tokens.test.ts`. It reads every `src/**/*.tsx` and splits each file into string-literal segments (between `'`, `"` or `` ` ``):

```ts
it('bright fills always carry ink text', () => {
  // segments containing bg-ball|bg-paddle|bg-pickle (not /NN tints) must not contain text-court|text-chalk|text-text
  expect(offenders(/\bbg-(ball|paddle|pickle)\b(?!\/)/, /\btext-(court|chalk|text)\b/)).toEqual([])
})
it('yellow is never used as text, border, ring or stroke (use accent)', () => {
  expect(grepSrc(/\b(text|border|ring|outline|stroke)-ball\b/)).toEqual([])
})
it('orange and green text use the theme-aware names', () => {
  expect(grepSrc(/\b(text|border|stroke)-(paddle|pickle)\b/)).toEqual([])
})
it('light theme defines every token', () => {
  const css = readFileSync('src/index.css', 'utf8')
  for (const t of ['page','surface','raised','line','text','muted','accent','win','live','fault'])
    expect(css).toMatch(new RegExp(`\\[data-theme='light'\\][^}]*--pk-${t}:`, 's'))
})
```

`offenders` / `grepSrc` return `file:line` strings.

- [ ] **Step 2: Run it.** Run: `npx vitest run tests/unit/theme-tokens.test.ts`. Expected: FAIL with lists of offenders (around 60 `bg-ball … text-court` segments, 17 `text-ball`).

- [ ] **Step 3: Rewrite `@theme` in `src/index.css`.**
  - Define `--pk-*` variables on `:root` (dark values) and on `[data-theme='light']` (light values) from Global Constraints.
  - Map them: `--color-page: var(--pk-page)`, and the same for each theme-aware token. `--color-court: var(--pk-page)`, `--color-chalk: var(--pk-text)`. `--color-ink: #111311`, `--color-ball`, `--color-ball-deep`, `--color-pickle`, `--color-paddle` fixed.
  - Set `color-scheme: dark` on `:root` and `light` on the light selector.
  - Change `html` background/color to page/text, and the focus outline to `var(--color-accent)`.

- [ ] **Step 4: Write and run `scripts/codemods/m9-tokens.mjs`.** It runs over `src/**/*.tsx`, per string-literal segment:
  - `text-court` → `text-ink` when the segment has `bg-ball|bg-paddle|bg-pickle|bg-fault`, or when it sits inside `.btn-primary`;
  - `text-court` stays where the segment has `bg-chalk` (inverse pair, flips with the theme);
  - `text-ball|border-ball|ring-ball|outline-ball|stroke-ball` → `…-accent`;
  - `text-paddle|border-paddle|stroke-paddle` → `…-live`;
  - `text-pickle|stroke-pickle` → `…-win`.
  - Also set `.btn-primary { color: var(--color-ink) }` in CSS.

  Run: `node scripts/codemods/m9-tokens.mjs`, then read `git diff --stat`. Expected: about 40 files changed, no non-class text changed.

- [ ] **Step 5: Run the guard and the suite.** Run: `npx vitest run tests/unit/theme-tokens.test.ts && npm test && npm run typecheck`. Expected: PASS, and the existing suite still green.

- [ ] **Step 6: Commit.**
  ```bash
  git add -A src scripts tests/unit/theme-tokens.test.ts
  git commit -m "feat(m9): theme tokens with a light palette; fills keep ink text"
  ```

### Task 2: Theme preference (System / Light / Dark)

**Files:**
- Create: `src/app/theme.ts`
- Modify: `src/main.tsx` (call `applyTheme(getThemePref())` before `createRoot`)
- Modify: `index.html` (keep one `<meta name="theme-color">`)
- Test: `tests/unit/theme.test.tsx`

**Interfaces:**
- Produces:
  - `type ThemePref = 'system' | 'light' | 'dark'`
  - `getThemePref(): ThemePref` (invalid stored values → `'system'`)
  - `setThemePref(p: ThemePref): void`
  - `resolveTheme(p: ThemePref, systemDark: boolean): 'light' | 'dark'`
  - `applyTheme(p: ThemePref): void`: sets `document.documentElement.dataset.theme` and the theme-color meta (`#111311` dark, `#f3f5f0` light)
  - `useTheme(): { pref: ThemePref; resolved: 'light' | 'dark'; setPref(p: ThemePref): void }`: listens to `matchMedia('(prefers-color-scheme: dark)')` while pref is `'system'`
- Task 4's `Segmented` drives it. The Me screen in Part 3 renders it. Part 1 exposes it on `/me` as a "Appearance" `Segmented` (see Task 5).

- [ ] **Step 1: Write the failing tests.**

```ts
it('defaults to system and ignores junk', () => { localStorage.setItem('pickle.theme','neon'); expect(getThemePref()).toBe('system') })
it('resolves system from the phone setting', () => { expect(resolveTheme('system', false)).toBe('light'); expect(resolveTheme('dark', false)).toBe('dark') })
it('applies data-theme and theme-color', () => { applyTheme('light'); expect(document.documentElement.dataset.theme).toBe('light'); expect(document.querySelector('meta[name=theme-color]')!.getAttribute('content')).toBe('#f3f5f0') })
it('follows the phone live only while on system', async () => { /* mock matchMedia with a controllable listener; renderHook(useTheme); flip → resolved changes; act(setPref('dark')); flip → stays dark; localStorage 'pickle.theme' === 'dark' */ })
```

- [ ] **Step 2: Run them.** Run: `npx vitest run tests/unit/theme.test.tsx`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `src/app/theme.ts`** and the `main.tsx` call.
- [ ] **Step 4: Run them.** Run: `npx vitest run tests/unit/theme.test.tsx && npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(m9): theme preference — system, light or dark, per device`

### Task 3: Type, uppercase and press-state rules

**Files:**
- Modify: `src/index.css` (`.display`, new `.brand-display`, `.btn`, `.label`, `.field`, `.panel`, the `.pressable` press state, the `::view-transition-*` fade, the reduced-motion rules)
- Modify: `src/components/Logo.tsx`, `src/pages/LandingPage.tsx`, `src/pages/landing/**` (`display` → `brand-display`)
- Modify: every app `*.tsx` with the `uppercase` utility (remove it outside landing and the Logo)
- Test: `tests/unit/type-rules.test.ts`

**Interfaces:**
- Produces:
  - **`.display`:** `wdth` 100, weight 650, `letter-spacing -0.02em`, `line-height 1.1`, no transform.
  - **`.brand-display`:** the old condensed rule.
  - **`.btn`:** sentence case, weight 700, 15px→16px, min-height 3rem, `.btn:active { transform: scale(.985) }`.
  - **`.label`:** 13px, weight 600, wdth 100.
  - **`.pressable:active`:** `scale(.985)` over 150ms.
  - **`::view-transition-old/new(root)`:** a 180ms fade, `animation: none` under reduced motion.

- [ ] **Step 1: Write the failing test.**

```ts
it('no uppercase utility outside the landing page and logo', () => {
  expect(grepSrc(/\buppercase\b/, { exclude: [/pages\/landing/, /LandingPage\.tsx/, /Logo\.tsx/] })).toEqual([])
})
it('condensed type only on brand moments', () => {
  const css = readFileSync('src/index.css','utf8')
  expect(rule(css, '.display')).not.toMatch(/wdth' 62|uppercase/)
  expect(rule(css, '.brand-display')).toMatch(/wdth' 62/)
  expect(grepSrc(/brand-display/).every((l) => /landing|Landing|Logo/.test(l))).toBe(true)
})
it('nothing smaller than 12px', () => { expect(grepSrc(/text-\[0\.(5|6)\d*rem\]|text-\[(9|10|11)px\]/)).toEqual([]) })
```

- [ ] **Step 2: Run it.** Run: `npx vitest run tests/unit/type-rules.test.ts`. Expected: FAIL (37 `uppercase` hits, the `.display` rule, `Form.tsx`'s `text-[0.625rem]`, the nav's `text-[0.6875rem]`).
- [ ] **Step 3: Update the CSS rules**, rename to `brand-display` in landing and the Logo, remove the `uppercase` utilities, and raise the sub-12px sizes to `text-xs`.
- [ ] **Step 4: Run it.** Run: `npx vitest run tests/unit/type-rules.test.ts && npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(m9): calm type — sentence case, condensed only for the brand, 12px floor, press state`

### Task 4: The `src/ui/` component set

**Files:**
- Create: `src/ui/Button.tsx`, `IconButton.tsx`, `Card.tsx`, `List.tsx` (List + ListRow), `Segmented.tsx`, `Tabs.tsx`, `Stat.tsx`, `Chip.tsx`, `EmptyState.tsx`, `Skeleton.tsx`, `Toast.tsx`, `Field.tsx`, `ActionBar.tsx`, `PageHeader.tsx`, `index.ts`
- Move: `src/components/Sheet.tsx` → `src/ui/Sheet.tsx`, title in `.display text-2xl`; keep a re-export at the old path. Re-export `Avatar` from `src/components/Avatar.tsx` in `src/ui/index.ts`.
- Test: `tests/unit/ui-kit.test.tsx`

**Interfaces** (produced; Parts 2–4 build only from these):
- `Button({ variant?: 'primary'|'quiet'|'ghost'|'danger'; size?: 'md'|'lg'; loading?: boolean; icon?: LucideIcon; to?: string; ...ButtonHTMLAttributes })`.
  - `md` is 44px high and `lg` is 52px.
  - With `to`, it renders a router `Link` (with `viewTransition`).
  - While `loading`, it is `aria-busy` and disabled.
- `IconButton({ label: string; icon: LucideIcon; to?: string; onClick? })`: 44×44, `aria-label={label}`.
- `Card({ as?, className?, children })`: surface, 22px corners, hairline shadow in light.
- `List({ label?: string; children })` → `<ul>`, with dividers between rows.
- `ListRow({ to?: string; onClick?; leading?: ReactNode; title: ReactNode; subtitle?: ReactNode; trailing?: ReactNode; chevron?: boolean })` → `<li>`, min-height 60px, the whole row is the tap target.
- `Segmented<T extends string|number>({ label: string; value: T; options: [T, string][]; onChange(v: T) })`: a `radiogroup` of `radio`s; ←/→ move and select.
- `Tabs({ label: string; tabs: { id: string; label: string }[]; value: string; onChange(id) })`: a `tablist`; scrolls sideways when it doesn't fit, with no label clipped.
- `Stat({ label: string; value: ReactNode; sub?: ReactNode })`.
- `Chip({ tone: 'win'|'loss'|'neutral'|'live'; children; label?: string })`: ≥22px, 12px bold, `aria-label` when given.
- `FormChips({ results: ('W'|'L')[] })`: replaces `components/Form.tsx`'s chips. Its `aria-label` is "Last 5: won, won, lost, …".
- `EmptyState({ icon: LucideIcon; title: string; action?: ReactNode })`.
- `Skeleton({ className })` and `PageSkeleton()`: a header bar, 3 card blocks, `role="status"`, `aria-label="Loading"`, `aria-busy="true"`.
- `Toast` and `useToast()`: `show(text: string)`, `role="status"`, auto-hide after 3s.
- `Field({ label: string; id: string; hint?: string; error?: string } & InputHTMLAttributes)`: 16px+, error linked via `aria-describedby`.
- `ActionBar({ children })`: fixed above the tab bar (`bottom: calc(4rem + env(safe-area-inset-bottom))`), and above the rail on `md:`.
- `PageHeader({ title: string; back?: { to: string; label: string }; action?: ReactNode })`: renders the `<h1 class="display text-3xl">`. Its top padding is `max(1rem, env(safe-area-inset-top))`.

- [ ] **Step 1: Write the failing tests**, one `it` per behaviour:

```tsx
it('Segmented is a radio group you can arrow through', async () => { /* render with 3 options; click 2nd → onChange(v2); keyboard ArrowRight from 2nd → onChange(v3); getAllByRole('radio') have aria-checked */ })
it('Tabs never clip a label', () => { /* render 4 tabs; tablist has overflow-x-auto class; each tab min-h-11 */ })
it('Button with to is a link; loading disables it', () => { /* getByRole('link',{name}); rerender loading → button aria-busy=true disabled */ })
it('ListRow with to makes the whole row one link', () => { /* getAllByRole('link') length 1, name includes title */ })
it('FormChips reads results in words', () => { expect(screen.getByLabelText('Last 3: won, lost, won')).toBeInTheDocument() })
it('PageHeader renders one h1 and a back link', () => { /* getByRole('heading',{level:1,name:'Groups'}); getByRole('link',{name:'Back to Home'}) */ })
it('Field links its error', () => { /* getByLabelText('Name') toHaveAccessibleDescription('Required') */ })
it('EmptyState shows its action', () => { /* getByRole('button',{name:'New match'}) */ })
```

- [ ] **Step 2: Run them.** Run: `npx vitest run tests/unit/ui-kit.test.tsx`. Expected: FAIL, modules missing.
- [ ] **Step 3: Implement the components** with Tailwind classes on the Task 1 tokens. Replace `components/Form.tsx`'s body with `FormChips` (same export name `Form`, same props), so Home, Rankings and the player page get readable chips now.
- [ ] **Step 4: Run them.** Run: `npx vitest run tests/unit/ui-kit.test.tsx && npm test && npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(m9): ui kit — buttons, lists, segmented, tabs, chips, empty state, skeleton, toast, field, action bar, page header`

### Task 5: Navigation — five tabs, tablet rail, new routes, page headers

**Files:**
- Modify: `src/app/AppLayout.tsx` (tabs, rail, header without the logo row, a slot for the `ActionBar`)
- Modify: `src/app/AppShell.tsx` (routes and redirects)
- Modify: the top-level page title of each page (`HomePage`, `MatchesPage`, `PlayersPage`, `GroupPage`, `RankingsPage`, `ProfilePage`, `PlayerProfilePage`, `RoulettePage`, `NewMatchPage`, `MatchDetailPage`, `NewTournamentPage`, `TournamentPage`, `AdminPage`, `AlertsGuidePage`) → `PageHeader`. Each page's own back link moves into `PageHeader.back`.
- Modify: `src/pages/ProfilePage.tsx` (add an Appearance `Segmented` bound to `useTheme`)
- Modify: tests that use the old tab names or paths (`ui.test.tsx`, `league-pages.test.tsx`, `roulette-page.test.tsx`, `admin.test.tsx`, `alerts-ui.test.tsx`, e2e specs). Rename only.
- Test: `tests/unit/navigation.test.tsx`

**Interfaces:**
- **Tabs:** `[{to:'/home',label:'Home',icon:House},{to:'/play',label:'Play',icon:CirclePlay},{to:'/groups',label:'Groups',icon:Users},{to:'/rankings',label:'Rankings',icon:ListOrdered},{to:'/me',label:'Me',icon:CircleUser}]`.
  - Each is a `NavLink` with `viewTransition`.
  - The active tab gets `aria-current="page"`.
  - Play is also active on `/play/pick`. Me is also active on `/matches` (history).
- **Routes:** `/play` → RoulettePage, `/play/pick` → PickTeamsPage, `/groups` → PlayersPage, `/me` → ProfilePage.
- **Redirects** keep `search` and `hash`: `/matches/new` → `/play`, `/matches/new/pick` → `/play/pick`, `/players` → `/groups`, `/profile` → `/me`.
- **Internal links:** every `Link`/`navigate` to an old path in `src/` is updated to the new path.
- **Layout:**
  - **Phone:** a bottom bar, 64px plus the safe area, 12px labels.
  - **`md:`** a left rail 88px wide with icons over labels, and the content column offset by it with a max width of 720px. No bottom bar.
  - **Header:** `PageHeader` per page. The logo row is removed from the layout; the sync indicator moves into `PageHeader`'s top-right via the layout (Task 6).

- [ ] **Step 1: Write the failing tests.**

```tsx
it('shows Home, Play, Groups, Rankings, Me and marks the current one', async () => { /* open('/home'); nav 'Primary' has 5 links in that order; Home aria-current=page */ })
it.each([['/profile','/me'],['/players','/groups'],['/matches/new','/play'],['/matches/new/pick?g=1','/play/pick?g=1']])('old link %s lands on %s', async (from, to) => { /* render with MemoryRouter + a LocationProbe; expect pathname+search */ })
it('Play stays selected on the pick-teams step', async () => { /* open('/play/pick'); Play aria-current=page */ })
it('Me has an Appearance setting that switches the theme', async () => { /* open('/me'); click radio 'Light' in group 'Appearance'; html data-theme=light; localStorage pickle.theme=light */ })
it('every app page has exactly one h1', async () => { /* for /home,/play,/groups,/rankings,/me: one heading level 1 */ })
```

- [ ] **Step 2: Run them.** Run: `npx vitest run tests/unit/navigation.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement the layout, routes, redirects, page headers and Appearance setting.** Update old paths in `src/` and test names.
- [ ] **Step 4: Run.** Run: `npm test && npm run typecheck`. Expected: all PASS. List any renamed test assertions in the commit body.
- [ ] **Step 5: Commit.** `feat(m9): Home · Play · Groups · Rankings · Me, tablet rail, page headers, old links redirect`

### Task 6: Sync indicator replaces "Saved on this device"

**Files:**
- Create: `src/ui/SyncIndicator.tsx`
- Delete: `src/components/StatusPill.tsx` (move `useOnline` to `src/lib/useOnline.ts` and update its imports)
- Modify: `src/app/AppLayout.tsx`, `src/pages/ScorePage.tsx` (wherever `StatusPill` is rendered)
- Test: `tests/unit/sync-indicator.test.tsx`

**Interfaces:**
- `SyncIndicatorView({ demo: boolean; online: boolean; sync: SyncState; pending: number; justSynced: boolean }): JSX.Element | null`. It is pure, and decides the text:

| Condition (first match wins) | Shows | Tone |
|---|---|---|
| `demo` | nothing (the DemoBanner says it) | — |
| `!online` or `sync==='offline'` | "Offline · N changes waiting", or "Offline · all saved" when N = 0 | live |
| `sync==='auth'` | link "Sign in again to sync" → `/login/:id` or `/profiles` | live |
| `sync==='error'` | "Sync paused · saved on this device" | live |
| `pending > 0` | "Syncing N changes…" | muted |
| `justSynced` | "Synced just now" (fades after 3s) | win |
| otherwise | nothing | — |

- `SyncIndicator()`: the wrapper. It reads `useOnline`, `useSyncState`, the pending count (same Dexie query as today) and `isDemoMode`. It sets `justSynced` for 3s when pending drops from >0 to 0 while online.
- Everything renders in `role="status"`.

- [ ] **Step 1: Write the failing tests.** One `it` per table row, rendering `SyncIndicatorView` and asserting the exact text, or `container` empty for "nothing". Plus one wrapper test: pending 2 → 0 shows "Synced just now". With fake timers, after 3s it's gone.
- [ ] **Step 2: Run them.** Run: `npx vitest run tests/unit/sync-indicator.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement**, swap it in, delete `StatusPill`, and update tests that asserted "Saved on this device" / "All synced".
- [ ] **Step 4: Run.** Run: `npm test && npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(m9): sync indicator — quiet when all is well, plain words when it isn't`

### Task 7: Skeleton loading, never a blank screen

**Files:**
- Modify: `src/app/App.tsx` (the top `Suspense` fallback → `AppSkeleton`: a page-colored screen with a tab-bar shape and `PageSkeleton`)
- Modify: `src/app/AppLayout.tsx` (wrap `<Outlet />` in `<Suspense fallback={<PageSkeleton />}>`, so the tabs stay while a page chunk loads)
- Modify: `src/app/AppShell.tsx` (the `RequireSession` loading `return null` → `<PageSkeleton />`)
- Test: `tests/unit/skeleton.test.tsx`

**Interfaces:**
- Consumes `PageSkeleton` (Task 4).
- Produces `AppSkeleton()` in `src/ui/Skeleton.tsx`.

- [ ] **Step 1: Write the failing tests.**

```tsx
it('keeps the tabs and shows a placeholder while a page loads', async () => {
  // render AppLayout with a route whose element is lazy(() => never-resolving promise)
  expect(await screen.findByRole('status', { name: 'Loading' })).toHaveAttribute('aria-busy', 'true')
  expect(screen.getByRole('navigation', { name: 'Primary' })).toBeInTheDocument()
})
it('the app shell fallback is not empty', () => { render(<AppSkeleton />); expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument() })
```

- [ ] **Step 2: Run them.** Run: `npx vitest run tests/unit/skeleton.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(m9): skeleton placeholders instead of blank screens while pages load`

### Task 8: Icons instead of emoji in controls and labels

**Files:**
- Modify: `src/components/TournamentBits.tsx`:
  - the Champions list → lucide `Trophy`;
  - the "Tournaments" heading → no emoji;
  - `ChampionBadge` → a `Trophy` icon plus "×N", keeping `aria-label`.
- Modify: `src/components/HistoryRow.tsx` (`🏆` → `Trophy` 16px, `aria-label="Tournament game"`)
- Modify: `src/pages/TournamentPage.tsx`:
  - line 69: `Trophy` + "Tournament · …";
  - line 293: `Coins` + "coin flip";
  - line 360: `Trophy`.
- Modify: `src/pages/AlertsGuidePage.tsx` (`🔔` → `Bell`)
- Modify: `tests/unit/tournament-ui.test.tsx` (`'🏆 ×1'` → `'×1'`)
- Test: `tests/unit/type-rules.test.ts` (add one `it`)

- [ ] **Step 1: Add the failing test.**

```ts
it('no emoji in app controls or labels (avatars and landing excepted)', () => {
  expect(grepSrc(/🏆|🪙|🔔|🥇|🥈|🥉/u, { exclude: [/pages\/landing/, /LandingPage\.tsx/, /\/\*\*|\/\//] })).toEqual([])
})
```

  The comments filter skips comment lines. Push notification text in `supabase/` isn't scanned.
- [ ] **Step 2: Run it.** Run: `npx vitest run tests/unit/type-rules.test.ts`. Expected: FAIL with 7 hits.
- [ ] **Step 3: Replace the emoji and update the tournament test copy.**
- [ ] **Step 4: Run.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(m9): icons instead of emoji in the app's controls and labels`

### Task 9: Screenshot and accessibility checks

**Files:**
- Create: `playwright.visual.config.ts`:
  - `testDir: 'tests/visual'`;
  - `webServer: npx vite --mode demo --port 5175 --strictPort`, `reuseExistingServer: true`;
  - projects `phone-dark` (390×844, `colorScheme:'dark'`), `phone-light`, `tablet-dark` (820×1180), `tablet-light`;
  - `expect.toHaveScreenshot.maxDiffPixelRatio: 0.002`;
  - `snapshotPathTemplate: 'tests/visual/__screens__/{projectName}/{arg}.png'`.
- Create: `tests/visual/seed.ts`, `seedDemo(page)`:
  - loads `/profiles`;
  - calls `page.clock.setFixedTime(new Date('2026-12-14T09:00:00+08:00'))`;
  - in `page.evaluate`, imports `/src/db/repo.ts` and `/src/db/schema.ts`;
  - creates the six players (Kean 🥒, Mariel 🦊, Mark 🐻, Jay 🐯, Sam 🦉, Ana 🐼), the group "Sunday Crew", and the 14 fixed doubles games;
  - sets `pickle.session.player_id` to Kean.

  The game list is the same one used for the audit; copy it into `tests/visual/fixtures.ts`.
- Create: `tests/visual/screens.spec.ts`:
  - for each of `/home`, `/play`, `/groups`, `/rankings`, `/me`, `/groups/:id`: `seedDemo`, `goto`, wait for no `[aria-busy=true]`, `expect(page).toHaveScreenshot(name + '.png', { fullPage: true, animations: 'disabled' })`;
  - then `new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag22aa']).analyze()`, and expect no `serious` or `critical` violations.
  - The theme comes from the project's `colorScheme` (pref stays `system`).
- Modify: `package.json` (scripts `"visual": "playwright test -c playwright.visual.config.ts"`, `"visual:update": "playwright test -c playwright.visual.config.ts --update-snapshots"`; dev dependency `@axe-core/playwright`)
- Modify: `README.md` (Scripts table rows for `visual` / `visual:update`, one line each)

- [ ] **Step 1: Write the spec and config, run once to create baselines.** Run: `npm i -D @axe-core/playwright && npm run visual:update`. Expected: 24 PNGs written (6 screens × 4 projects).
- [ ] **Step 2: Open the baselines and check them by eye** against the audit's Part 1 items. Light screens must have no yellow text. Record anything off as a fix inside this task and re-run `visual:update`.
- [ ] **Step 3: Prove the check bites.** Temporarily change `--pk-surface` dark to `#2b2e2b`, run `npm run visual`, and expect FAIL with screenshot diffs. Revert, run `npm run visual`, and expect PASS with 0 axe serious/critical.
- [ ] **Step 4: Commit.**
  ```bash
  git add playwright.visual.config.ts tests/visual package.json package-lock.json README.md
  git commit -m "test(m9): screenshot baselines (phone, tablet × dark, light) and axe checks"
  ```

### Task 10: Ship Part 1

**Files:**
- Modify: `docs/design/m9-ux-audit.md` (tick items 1–11 and say how each was fixed, one line each)

- [ ] **Step 1: Full verification.** Run: `npm run typecheck && npm test && npm run build && npm run test:build && npm run visual`. Expected: all PASS.
- [ ] **Step 2: Browser check in demo mode (5174)**, at phone and tablet sizes, in light and dark:
  - tabs and rail;
  - old links redirect;
  - Appearance switch;
  - reduced motion;
  - keyboard focus visible in both themes.

  Screenshot proof.
- [ ] **Step 3: Commit the audit ticks**, push `feat/m9-ui-rework`, and open the PR.
  - The body has the real-phone checklist below and ends with the Claude Code attribution line.
  - **Checklist (iPhone and Android, Vercel preview):**
    1. Tabs reachable one-handed.
    2. Nothing under the notch or home bar, installed and in the browser.
    3. Switch Me → Appearance between Light, Dark and System, and flip the phone's dark mode.
    4. Airplane mode → the header says "Offline · …"; back online → "Synced just now".
    5. Open each tab on a slow connection: a placeholder shows, never a blank screen.
    6. Rotate a tablet: the rail stays, nothing is cut off.
