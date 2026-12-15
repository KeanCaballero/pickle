# M15: Rivalries & Share Cards — Design Specification

**Date:** 2026-12-15  
**Branch:** `feat/m15-rivalries-share-cards`  
**Worktree:** `pickle-m15`

## 1. Existing Behavior (Audit)

- **Rivalry domain (`src/domain/profile.ts`)**: `bestPartners()`, `rivals()`, `topRival()` (2+ games, most played then closest record), `headToHead()` (together vs against), and `bestDuos()` (3+ games). `src/domain/breakdown.ts` adds `rivals()` for toughest/favourite opponents (3+ games).
- **Profile UI (`src/components/PlayerOverview.tsx`)**: Shows a basic "You vs {name}" card (Together / Against W–L) on other players' profiles and a plain 5-row Rivals list (name + W–L). No win %, singles/doubles split, closest-rivalry highlight, recent head-to-head match list, or incomplete-history notice on rivalries.
- **Stats Compare (`src/components/PlayerStats.tsx`)**: Supports Group and Format (`All` / `Singles` / `Doubles`) filters and a `Compare with` player selector showing Against / Together W–L and rating lines, without recent head-to-head matches or singles/doubles breakdown.
- **Shareable moments**: Completed match detail (`MatchDetailPage.tsx`), past season champions (`RankingsPage.tsx`, `CHAMPION_MIN_MATCHES = 5`), best duos (`GroupPage.tsx`, 3+ games), and earned badges (`Achievements.tsx`, `earnedAt !== null`) all exist locally, with no share card generator or PNG export.

## 2. Proposed User Experience

### A. Rivalries Experience
1. **Rivals Overview (`PlayerOverview.tsx`)**:
   - Displays **Highlights** when supported by completed matches:
     - **Most played** (`topRival` rule: 2+ games, most games, tie-break closest record).
     - **Closest rivalry** (3+ games, smallest `|wins - losses|`, tie-break most games).
     - **Most wins** (1+ win, highest wins, tie-break highest win rate).
   - Displays the Rivals list with avatar, name, games played, `W–L`, and win percentage.
   - Honest empty state when no completed opponents exist, and an incomplete-history note when `!historyComplete`.
2. **Head-to-Head Comparison (`RivalryPanel.tsx`)**:
   - Used in both the "You vs {name}" section on another player's profile and the `Compare with` section in `PlayerStats.tsx`.
   - Clearly separates **Against** (opponents) from **Together** (partners) — never combining them.
   - Shows total games against, Player A wins, Player B wins, win percentages, rivalry label (`Close rivalry` / `Leading` / `Trailing` when 3+ games), **Singles** vs **Doubles** record, latest result, and recent head-to-head match history (date, score, winner, format, group).
   - Respects Group and Format (`All` / `Singles` / `Doubles`) filters consistently across stats and recent match list.
   - Indicates when stats are based on loaded history (`!complete`).

### B. Branded Share Card Generator
1. **Five Card Types** (derived strictly from completed local/synced data):
   - **Match Result**: PICKLE wordmark, both teams (names/avatars/initials), final score, winner badge, match date, format (`Singles` / `Doubles`). Completed matches only.
   - **Head-to-Head**: Both players, `A vs B`, total matches against, wins/losses, win percentages, supported label (`Close rivalry` / `Leading` / `Trailing`).
   - **Season Champion**: Group name, season label, champion name, final standing & record, champion badge. Past finished seasons only, `record.games >= CHAMPION_MIN_MATCHES (5)`.
   - **Best Duo**: Both partner names, combined `W–L`, win rate %, games played together (`>= 3` games).
   - **Achievement**: Player name, earned badge title & description, earned date, PICKLE branding. Earned badges only (`earnedAt !== null`).
2. **Visual Identity & Dimensions**:
   - Deep charcoal `#111311`, surface `#1b1e1b`, warm cream `#f4f1e8`, muted `#a3a89f`, lime `#cff26b`, orange `#ff7a2f`, Archivo Variable condensed bold typography.
   - Export sizes: **Portrait** (`1080 × 1350`, 4:5) and **Square** (`1080 × 1080`, 1:1).
3. **Preview & Export**:
   - `ShareCardSheet.tsx` shows an aspect-ratio-locked preview, size toggle (`Portrait` / `Square`), **Download PNG**, and **Share** (Web Share API with `files` when supported, graceful cancellation handling, and download fallback when unsupported).
4. **Entry Points** (only when eligible data exists):
   - `MatchDetailPage.tsx` (completed match)
   - `PlayerOverview.tsx` ("You vs") & `PlayerStats.tsx` ("Compare with") when `against.games > 0`
   - `RankingsPage.tsx` (`ChampionCard` when `season.champion` is non-null)
   - `GroupPage.tsx` (`BestDuos` row)
   - `Achievements.tsx` (earned badge row in "See all" sheet)

## 3. Technical Architecture

- **Pure Domain**:
  - `src/domain/rivalry.ts`: pure rivalry summary, highlights, filtering, and recent match list. `src/domain/profile.ts` remains unchanged.
  - `src/domain/shareCard.ts`: pure payload types, eligibility/data builders, safe filename generator, and SVG card renderer (`renderShareCardSvg`).
- **Browser Export**:
  - `src/lib/shareCardExport.ts`: renders SVG to offscreen `<canvas>` at exact `1080×1350` or `1080×1080` and produces a real `image/png` `Blob`, triggers download, or invokes `navigator.share({ files })` with cancellation/unsupported handling.
- **No database changes**: zero new Supabase tables, migrations, or server-side image storage.

## 4. Testing Strategy (TDD)

- `tests/unit/rivalry.test.ts`: against vs together, singles vs doubles, highlights (most played, closest, most wins), ties, empty history, filters, incomplete history flag.
- `tests/unit/share-card.test.ts`: all 5 card types, eligibility guards (unfinished match, locked achievement, <5 season games), XML escaping, long names, dimensions (`1080×1350` / `1080×1080`), filename sanitization.
- `tests/unit/share-export.test.ts`: PNG blob export, Web Share API (`canShare` supported, `AbortError` cancellation, unsupported fallback to download, error handling).
- `tests/unit/rivalry-share-ui.test.tsx`: Rivals overview, H2H panel, filters, ShareCardSheet preview, download/share actions, entry-point visibility.
