# M24 — AAA Multi-Device Polish & Minimal-Scroll Layout Design

**Goal:** Make PICKLE feel like a studio-grade AAA product across Phone (390px), Tablet (768px), and Laptop/Desktop (1280px+) while sharply reducing vertical scrolling.

## Settled Design Decisions (from Grilling Rounds 1–2)
1. **Wide Desktop Shell & Upgraded Rail (`AppLayout.tsx`):** Expand `AppLayout` to `lg:max-w-[1160px]` across all app pages (phone `560px`, tablet `780px`). Upgrade the `md:`+ left rail with the PICKLE mark, active-pill highlight, and a dedicated desktop `Inbox` shortcut with live unread indicator.
2. **Compact `/home` Live Stack & 2-Column Bento (`HomePage.tsx`):** Cap visible `Live now` matches to 2 by default with a `Show all N live` / `Show fewer` toggle (2-col grid on `sm:`+), and split `/home` into a 2-column Bento dashboard on `lg:` (KPIs + Live + Recent on left; Next Game + Groups on right).
3. **Slash Scrolling on `/me` & `/players/:id` (`ProfilePage.tsx`, `PlayerOverview.tsx`):** Add a sticky 1-tap section jump bar (`Overview · Stats · Games · Settings`), arrange `PlayerOverview` in a 2-column Bento dashboard on `lg:` (Achievements/Kudos/Games/Rivals left; Stats/Breakdown/Groups right), and arrange `ProfilePage` Settings in a 2-column grid on `md:`+. Preserve `#alerts` deep links and full DOM mount for zero test/accessibility regressions.
4. **Zero-Scroll `/play` Setup on Desktop (`RoulettePage.tsx`):** Split `Who's here?` (left) and `Game` settings + `Pick teams myself` (right) into a 2-column grid on `lg:`.
5. **Verification:** Full `typecheck`, `vitest`, `build`, `test:build`, plus live-mode screenshots across Phone (390px), Tablet (768px), and Laptop (1280px).
