# Gap register — M1 slice

**Perimeter:** `src/**`, `tests/**`, `index.html`, `vite.config.ts`, `vercel.json` (commit `1f88599`).
Sub-slice A = domain, db, lib, session, hooks. Sub-slice B = pages, components, layout, styles.
**Entry points:** `src/main.tsx`, routes in `src/app/App.tsx`.
**Blast radius:** everything M2 sync will read (Dexie tables, event shape).
**Spec:** `PICKLE_MASTER_PROMPT.md` · **Audit:** [baseline-audit.md](baseline-audit.md) · **Design:** [target-design.md](target-design.md)

**Current phase:** 5 — forward execution

| ID | Axis | Gap | Evidence | Forward fix | Sev | Effort | Status |
|----|------|-----|----------|-------------|-----|--------|--------|
| G-001 | practice | PIN hash stored on the `players` row that M2 will sync | `src/db/schema.ts` `PlayerRow.pin_hash` | Dexie v2: move hashes to local-only `local_pins`, upgrade moves existing data | P1 | S | open |
| G-002 | practice | Demo data and real data share one IndexedDB name | `src/db/schema.ts` `new PickleDB()` | DB name `pickle-demo` in demo mode, `pickle` when Supabase is configured; existing demo data migrated by rename-on-open | P1 | S | open |
| G-003 | practice | Engine-ignored events (rally while paused/decided, finish while undecided) are persisted | `src/db/repo.ts` `appendEvent`; live seq 6 on match #002 | Pure `accepts(state, payload)` in `scoring.ts`; `appendEvent` returns `null` and writes nothing when rejected | P2 | S | open |
| G-004 | practice | Score correction not validated (negative scores, server not on serving team) | `src/domain/scoring.ts` `SCORE_CORRECTED` | Validate in engine; invalid corrections are ignored (and rejected by `accepts`) | P2 | S | open |
| G-005 | practice | Spec §20 UI tests missing: scoring flow, history, empty states | `tests/unit/ui.test.tsx` | RTL tests for start → score → undo → finish → history, plus empty states | P1 | S | open |
| G-006 | practice | Record stats computed in a page, not `src/domain/` | `src/pages/HomePage.tsx` | `src/domain/stats.ts` `playerRecord()` with tests; Home uses it | P2 | S | open |
| G-007 | missing | No CI; no dependency updates | no `.github/` | GitHub Actions: `npm ci`, typecheck, test, build; Dependabot (npm, weekly) | P2 | S | open |
| G-008 | missing | No lint; stale disable comment | `src/pages/ScorePage.tsx:250` | Try typescript-eslint + react-hooks on TS 7; if incompatible → wont-fix with reason. Remove stale comment either way | P2 | S | open |
| G-009 | thinking | Five significant decisions have no written record | see target-design §ADR drafts | Draft ADRs, owner confirms, then write to `docs/adr/` | P2 | S | open |
| G-010 | missing | No security headers | `vercel.json` | CSP + frame/referrer headers — **M2**, needs the Supabase origin for `connect-src` | P2 | S | deferred-M2 |
| G-011 | missing | Match numbers are `count + 1` per device; two phones collide | `src/db/repo.ts` `startMatch` | Server-assigned number (identity) — **M2**; show "—" until synced | P1 | M | deferred-M2 |
| G-012 | missing | Avatar choices named only by emoji | `src/pages/CreateProfilePage.tsx` (probe: labels `🥒 🔥 ⚡`) | — | P3 | S | wont-fix: screen readers announce emoji names ("fire", "fox"); revisit if a tester reports confusion |
| G-013 | missing | 430/1440px, keyboard-only and reduced-motion not browser-checked | spec §19 | Fold into the M2 browser verification pass | P2 | S | deferred-M2 |
| G-014 | missing | `/players/:id` shows the list; `events.ts`, e2e, docs absent | `src/app/App.tsx` | Planned in M2/M3 (target-design) | P3 | M | deferred-M2/M3 |
| G-015 | selection | TypeScript 7.0.2 (native compiler) is new; tooling compatibility unknown | `package.json` | Keep; record in ADR; G-008 is the first compatibility probe | P3 | S | open |
| G-016 | selection | Single 427 kB chunk; landing and app ship together | build output | Route-level `lazy()` split of landing vs app — **M2** alongside PWA precache | P3 | S | deferred-M2 |
