# M15: Rivalries & Share Cards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver an engaging Rivalries & Head-to-Head experience and a client-side Branded Share Card Generator (PNG export + Web Share API) built on PICKLE's completed-match domain data.

**Architecture:** Pure domain modules (`src/domain/rivalry.ts`, `src/domain/shareCard.ts`) compute rivalry breakdowns and SVG share cards without I/O. Browser export (`src/lib/shareCardExport.ts`) rasterizes the SVG to a `1080×1350` or `1080×1080` PNG `Blob` and handles download/Web Share. UI components (`RivalryPanel.tsx`, `ShareCardSheet.tsx`) integrate cleanly into existing pages without new routes or database changes.

**Tech Stack:** React 19, TypeScript, Tailwind CSS v4, Vitest, React Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-15-m15-rivalries-share-cards-design.md`

## Global Constraints
- Preserve `src/domain/profile.ts` existing behavior and definitions.
- No new Supabase tables, migrations, RLS changes, or server-side image generation.
- Never expose PINs, auth tokens, or private group join codes.
- All stats and share cards derive strictly from completed matches and existing eligibility rules (Season Champion >= 5 matches, Best Duo >= 3 matches, earned achievements only).
- Test-first (TDD): write failing tests before implementing each module.

## Review Focus
- Incomplete/paginated history: UI must clearly state when rivalry stats reflect loaded history rather than full lifetime history.
- Long player/group names and XML characters (`&`, `<`, `>`): SVG share cards must escape and truncate safely without clipping or breaking SVG markup.
- Web Share API cancellation (`AbortError`) and unsupported browsers: must not report success on cancel and must fall back cleanly to PNG download.
- Partner vs Opponent distinction: Together and Against records must never be combined.
- Zero-game / tied-rivalry edge cases: no division by zero (`winRate: null` when 0 games), honest empty states.

---

### Task 1: Pure Rivalry Domain (`src/domain/rivalry.ts`)
- [ ] Write failing tests in `tests/unit/rivalry.test.ts` covering `rivalrySummary`, `rivalHighlights`, `rivalOverviewList`, group/format filters, singles/doubles split, together vs against, ties, and empty history.
- [ ] Run `npx vitest run tests/unit/rivalry.test.ts` and verify failure.
- [ ] Implement `src/domain/rivalry.ts`.
- [ ] Run `npx vitest run tests/unit/rivalry.test.ts` and verify pass.

### Task 2: Pure Share Card Domain (`src/domain/shareCard.ts`)
- [ ] Write failing tests in `tests/unit/share-card.test.ts` covering all 5 card types, portrait (`1080×1350`) and square (`1080×1080`) SVG output, XML escaping, long name truncation, eligibility helpers, and filenames.
- [ ] Run `npx vitest run tests/unit/share-card.test.ts` and verify failure.
- [ ] Implement `src/domain/shareCard.ts`.
- [ ] Run `npx vitest run tests/unit/share-card.test.ts` and verify pass.

### Task 3: PNG Export & Web Share (`src/lib/shareCardExport.ts`)
- [ ] Write failing tests in `tests/unit/share-export.test.ts` covering SVG-to-PNG blob conversion, download trigger, Web Share API file sharing, `AbortError` cancellation, and unsupported fallback.
- [ ] Run `npx vitest run tests/unit/share-export.test.ts` and verify failure.
- [ ] Implement `src/lib/shareCardExport.ts`.
- [ ] Run `npx vitest run tests/unit/share-export.test.ts` and verify pass.

### Task 4: Rivalry & Share Card UI Components (`RivalryPanel.tsx`, `ShareCardSheet.tsx`) and Entry Points
- [ ] Write failing UI tests in `tests/unit/rivalry-share-ui.test.tsx` covering Rivals overview highlights, H2H comparison with filters, ShareCardSheet preview/size toggle/download/share, and entry points on MatchDetail, PlayerOverview, PlayerStats, RankingsPage (Champion), GroupPage (BestDuos), and Achievements.
- [ ] Implement `src/components/RivalryPanel.tsx` and `src/components/ShareCardSheet.tsx`.
- [ ] Wire entry points into `PlayerOverview.tsx`, `PlayerStats.tsx`, `MatchDetailPage.tsx`, `RankingsPage.tsx`, `GroupPage.tsx`, and `Achievements.tsx`.
- [ ] Run `npx vitest run tests/unit/rivalry-share-ui.test.tsx` and existing unit tests.

### Task 5: Full Verification & Documentation
- [ ] Update `README.md` and `docs/ARCHITECTURE.md` for M15.
- [ ] Run `npm run typecheck`, `npx vitest run --maxWorkers=2`, `npm run build`, `npm run test:build`, `npm run visual`, and `npm run e2e`.
- [ ] Inspect any visual diffs; update only intentional snapshots if needed.
- [ ] Commit, push `feat/m15-rivalries-share-cards`, and open PR to `main`.
