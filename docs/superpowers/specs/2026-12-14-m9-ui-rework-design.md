# M9 — UI/UX rework (design)

Status: draft for approval · 2026-12-14

## Why

PICKLE works, but it looks and feels like a hobby project. Screens shout (giant
uppercase headings that push the content below the fold), every page styles its
own cards and buttons, there's no light theme for outdoor sun, landscape scoring
breaks, and tablets get a stretched phone. Kean wants it to feel like a product a
big company made: professional, consistent and mobile-first on iPhone, Android
and tablets. M9 does that **before** any new features (M10–M13), so new screens
are only ever built once, in the new style.

Success means:
- every problem in [the audit](../../design/m9-ux-audit.md) (39 items) is fixed;
- every screen passes the quality bar below;
- Kean has checked each part on his own phone before merging it.

## Goals

1. **One design system.** Tokens, plus a small component set in `src/ui/`, used by every screen.
2. **Direction B, "Calm premium"** (chosen 2026-12-14 from [the mockup](../../design/m9-directions.html)):
   - normal-width Archivo, with more space;
   - grouped lists and soft large corners;
   - yellow used only on the one main action per screen.
3. **Light and dark themes.** The app follows the phone's setting by default. Kean asked for light mode explicitly.
4. **New navigation:** Home · Play · Groups · Rankings · Me.
5. **Mobile first:** thumb reach, safe areas, the notch, the keyboard. Plus a tablet layout and a landscape scoreboard.
6. **The UI-side upgrades from Kean's roadmap table:**
   - keep the screen awake while scoring, with optional vibration;
   - show the PickleRank +/− right after a game;
   - show sync state (last synced, changes waiting);
   - history search, filters and date ranges;
   - clearer install guidance and offline recovery.

## Non-goals

- **No new features or server changes.** That means no scheduling, QR, feed, inbox, seasons or achievements logic. The Achievements row in the mockup is M11. In M9 Me shows no badge row at all.
- **No new brand.** The palette, Archivo and the PICKLE logo stay.
- **No new UI libraries** (no shadcn, Radix or Framer Motion). Tailwind v4 and our own components only.
- **Roulette substitutions and queue controls** belong to M10, with RSVP → Roulette.
- **Admin issue reports and system health** are dropped. A "Report a problem" email link goes in Me instead.

## Anti-goals (a failure even if it "works")

- A screen that is redesigned but still has an audit problem.
- A light theme where anything is hard to read in sun (below WCAG AA).
- A blank screen at any point, whether loading or on a slow network.
- Any change to scoring rules, rating maths, sync behaviour or stored data.
- A half-redesigned app sitting on `main` for long. Each part fully finishes the screens it touches.

## Constraints

- **Stack stays as is:** React 19, Vite, Tailwind v4, Dexie, Supabase, vite-plugin-pwa. All 316+ unit tests stay green. Tests may change where copy or roles change, but behaviour assertions stay.
- **The CSP from M2 applies.** No external fonts or scripts. Archivo comes from `@fontsource-variable/archivo` as today.
- **Accessibility:**
  - WCAG 2.2 AA;
  - visible keyboard focus;
  - every control has a name;
  - `prefers-reduced-motion` is respected.
- **Mobile rules:**
  - tap targets at least 44×44px;
  - text boxes at least 16px;
  - number keypad for PINs and scores;
  - nothing works only on hover;
  - no content under the notch or home bar;
  - no layout jump when the keyboard opens.
- **Speed:** every screen responds within 100ms to a tap. Loading shows a placeholder in the page's shape (skeleton), never a blank page.

## Approaches considered

| Approach | Trade-off |
|---|---|
| **A · Broadcast** (TV-scorebug style: condensed, heavy, team stripes) | Strongest on the court. Loud and tiring on everyday screens, and shouty in light mode. |
| **B · Calm premium** ✅ chosen | Quiet and spacious. Reads as premium and wears well. The score screen stays readable thanks to 130px+ numbers. |
| Mix (B everywhere, A's scoreboard) | Recommended by Claude. Kean chose pure B. |

For components: our own `src/ui/` set (✅) vs adding shadcn/Radix. Our own keeps
the bundle small and matches the existing Tailwind setup. The only thing Radix
would buy is focus-trapped dialogs, and the existing `Sheet` already does that.

## The design

### Tokens (CSS variables, set per theme on `<html data-theme>`)

| Token | Dark | Light | Use |
|---|---|---|---|
| `bg` | `#111311` | `#f3f5f0` | page |
| `surface` | `#1b1e1b` | `#ffffff` | cards, lists |
| `raised` | `#232723` | `#e9ede4` | quiet buttons, inputs |
| `line` | `#2c302c` | `#d7ddd0` | dividers |
| `text` | `#f4f1e8` | `#111311` | body |
| `muted` | `#a3a89f` | `#545c4f` | secondary text (≥4.5:1 on surface) |
| `accent` | `#cff26b` | `#2f6b1a` | links, highlighted text, chart lines |
| `ball` / `on-ball` | `#cff26b` / `#111311` | same | main action fill (never text on light) |
| `win` | `#5dae3b` | `#2f7d1c` | wins, + deltas |
| `live` / `rival` | `#ff7a2f` | `#b8400b` | live, losses' − deltas, rival |
| `fault` | `#ff5a4f` | `#c42b20` | errors, destructive |

Existing Tailwind color names (`court`, `surface`, `ball`, …) are remapped onto these variables, so the old classes keep working while screens move over.

**Theme setting:** Me → Appearance → System / Light / Dark. The default is System, and the choice is saved per device. The `<meta name="theme-color">` follows the active theme. *(The override is Claude's call: phones in a bright gym sometimes want dark.)*

**Shape:**
- **Radius:** 22px for cards, 14px for small controls, full pill for buttons.
- **Spacing:** a 4px scale. Screen padding 20px, gaps between sections 20px.
- **Depth:** no shadows in dark. In light, a single hairline shadow (`0 1px 2px` at 6%).

**Type** (Archivo Variable, `wdth` 100; the condensed width is kept only for the wordmark and the landing hero):

| Style | Size / line height | Weight | Notes |
|---|---|---|---|
| Title | 30/32 | 650 | −0.02em |
| Section | 15 | 650 | |
| Body | 16/24 | 400 | |
| Small | 13/18 | 400–600 | the 12px floor is for chips only |
| Numbers | — | 600 | `tabular-nums` everywhere |
| Score | 130px+ | 600 | on the scoreboard |
| Stat | 28–60px | 600 | |

Sentence case everywhere, and no uppercase UI text.

**Icons:** lucide only, with emoji only for player avatars. 🏆 🪙 🔔 and the W/L emoji go. W/L become chips: 22px, 12px bold, colored by `win` / `loss`.

**Motion:**
- 150–250ms, `cubic-bezier(.2,.8,.2,1)`.
- Uses: the score ticks up on change, sheets slide up, page changes use the View Transitions API where supported (a fade-through, falling back to none), and a press state on every tappable thing (scale .985).
- Nothing loops except the live dot.
- All of it is off under reduced motion.

### Components (`src/ui/`)

| Component | Notes |
|---|---|
| `Button` | primary / quiet / ghost / danger; sizes 44 and 52px |
| `IconButton` | 44px |
| `Card` | |
| `List` + `ListRow` | leading avatar or icon, title, subtitle, trailing value or chevron; 60px minimum height |
| `Segmented` | 44px |
| `Tabs` | scrollable when they don't fit |
| `Sheet` | the existing one, restyled |
| `Stat` | |
| `Chip` | W/L, status |
| `Avatar` | |
| `EmptyState` | icon, one line, one action |
| `Skeleton` | |
| `Toast` | |
| `Field` | |
| `ActionBar` | fixed above the tabs, for the screen's main action |
| `PageHeader` | back button, title, trailing action; sits under the safe area |

Every screen is built only from these, plus screen-specific layout.

### Navigation and layout

- **Tabs:** Home `/home` · Play `/play` · Groups `/groups` · Rankings `/rankings` · Me `/me`.
- **Old routes:** `/matches/new` → `/play`, `/players` → `/groups`, `/profile` → `/me`. Match history (`/matches`) is reached from Me ("Your games") and from each group's Matches tab.
- **Phone layout:** a single column (max 560px), the `PageHeader` at the top, the `ActionBar` above the tabs when a screen has a main action, and the bottom tab bar.
- **Tablet (≥768px):**
  - the tabs become a left **side rail**;
  - Groups, Rankings and a group's tournaments show **list + detail side by side**;
  - other screens are a centered column up to 720px.
- **Landscape phone/tablet on the score screen:** the two sides sit **next to each other**, each filling half the screen, with tools in a slim bar. Nothing scrolls.

### Screens (what changes, by part)

**Part 1 — Foundation**
- Tokens, themes, `src/ui/`, `PageHeader`, tab bar and rail, the new routes and redirects.
- Skeleton loading for every lazy route (Suspense fallbacks shaped like the page).
- The sync indicator replaces the "Saved on this device" pill:
  - normally hidden;
  - when offline: "Offline · 3 changes waiting";
  - after reconnecting: "Synced just now", which fades.
- Audit items: 1–11.

**Part 2 — Play**
- **Roulette:**
  - who's here, format, teams, courts and points as one tidy form;
  - **Spin** in the `ActionBar` with a reason when disabled ("Pick at least 4 players");
  - the points row stays on one line.
- **Score screen:**
  - player names on each side;
  - a press state, and the score ticks up on change;
  - the call (7–5–2) at the top;
  - a Wake Lock while the screen is open;
  - Finish appears only when the game is over, as a bottom card: result, PickleRank change ("1049 → 1064, you pass Mark for #1"), **Save result**;
  - landscape layout;
  - vibration on by default where `navigator.vibrate` exists, with a switch in Me shown only there.
- Live match and match detail pages are restyled.
- Audit items: 12–21.

**Part 3 — Home, Groups, Rankings, Me**
- **Home:**
  - one compact greeting line with the date;
  - a live game card with **Resume scoring** / **Watch**;
  - stat tiles (PickleRank with its last change, rank, win rate);
  - recent games written from your side ("Beat Sam & Jay · with Mariel · 11–9 · +15");
  - your groups;
  - empty states for brand-new players.
- **History** (`/matches`):
  - your team always first, with the +/−;
  - search by player name;
  - filters (group, singles/doubles, won/lost) and a date range (this week, this month, all, or custom);
  - compact rows.
- **Groups:**
  - **list:** each row shows last activity;
  - **group page:** a header with Invite as a header action (it opens a sheet with the code), tabs (Rankings, Matches, Tournaments, Members) that fit or scroll, and Best duo moved inside the Rankings tab.
- **Rankings:** rows that never wrap, your row highlighted, and a 5-game form strip.
- **Me:**
  - your PickleRank card, the stats and charts from today's player page (axes labelled, empty months hidden), best partner and rival;
  - settings grouped as Turn alerts, Appearance, Vibration, Install app, Report a problem, Switch player;
  - Admin as a quiet row, only for the admin.
- **Other players' pages** share the same layout, without the settings.
- Audit items: 22–35.

**Part 4 — Tournaments, sign-in, landing, final checks**
- **Tournaments:** pages rebuilt on the components (icons instead of emoji, cleaner standings, a bracket that scrolls sideways on phones and sits side by side on tablets).
- **Who's playing, Create profile, PIN login:** a short first-run explanation, visible focus on the avatar picker, and a number keypad.
- **Install / alerts guide:** clearer steps, plus an offline recovery screen ("You're offline. Your games are saved and will sync.").
- **Landing page:** moved onto the same tokens and components, in both themes.
- **Final audit pass** and screenshot baselines.
- Audit items: 36–39.

### Testing

- **Unit/UI tests:** the existing Vitest suites stay green. New tests cover:
  - the theme setting;
  - route redirects;
  - the History filters and search;
  - the "your side first" wording;
  - the game-over card's rating change;
  - the vibration switch hidden without `navigator.vibrate`;
  - Wake Lock requested and released.
- **Screenshot checks** (new, Playwright, run locally like E2E):
  - every screen in demo mode with a fixed seed and a fixed clock;
  - at 390×844 and 820×1180, in dark and light;
  - the score screen also at 844×390.
  - Baselines are committed. A pixel diff over the threshold fails the run.
  - Added in Part 1 for the screens it touches, and grown in each part.
- **Accessibility check:** axe on each screen inside the same Playwright run (no serious or critical violations).
- **Real-phone check:** each part's PR includes a 2-minute checklist for Kean to run on his iPhone/Android via the Vercel preview link before merging.

### Delivery

Four PRs (Parts 1–4), in order, each live and usable on its own. Kean merges each one.

## Left to the builder

- Exact component APIs and file split inside `src/ui/`.
- Skeleton shapes per screen.
- The screenshot diff threshold (start at 0.2%).
- How the View Transition is wired into React Router.
- Copy for empty states, within the voice: plain, sentence case, an action, no apology.

## Calls Claude made (check these)

1. The theme setting has a manual override (System / Light / Dark), not just System.
2. Condensed Archivo (`.display`, wdth 62) is dropped from app screens, and kept only for the brand moments: the PICKLE wordmark and the landing page hero.
3. Vibration defaults to **on** where supported.
4. The tablet breakpoint is 768px, and list + detail panes start there.
5. Old URLs redirect, so links people have saved still work.
6. The Achievements row in the mockup waits for M11. Me shows no empty badge row in M9.
