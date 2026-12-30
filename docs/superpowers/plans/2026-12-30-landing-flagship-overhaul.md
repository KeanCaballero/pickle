# PICKLE — Flagship Landing Page Overhaul (Track 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform the public `LandingPage` into a memorable, 60fps flagship showcase using `ogl` (3D perforated pickleball + carbon paddle over glowing court lines), `lenis` + `gsap` ScrollTrigger (single-loop scroll choreography), and restrained token-aligned Magic UI accents, while keeping a full instant-rollback backup at `LandingPageClassic.tsx` / `/classic`.

**Architecture:** Keep the 21 in-app PWA routes completely untouched. Archive the existing landing page verbatim as `src/pages/LandingPageClassic.tsx` (routed at `/classic` + 1-line toggle `USE_CLASSIC_LANDING` in `src/app/App.tsx`). Lazy-load `HeroCourt3D` (OGL WebGL2) inside `LandingPage` with `<HeroArt />` as the 0-CLS `<Suspense>` and no-WebGL/reduced-motion fallback, drive Lenis + ScrollTrigger on a single `gsap.ticker` loop inside `useLandingMotion.ts`, and add zero-bloat Magic UI accents (`BorderBeam`, `SpotlightCard`, `NumberTicker`, `FeatureMarquee`) in `src/pages/landing/MagicAccents.tsx`.

**Tech Stack:** React 19, TypeScript (strict), Tailwind v4 (`--pk-*` tokens), `ogl`, `lenis`, `gsap` (+ `ScrollTrigger`), Vitest, Playwright / Browser QA.

**Spec:** [2026-12-30-landing-flagship-overhaul-design.md](file:///c:/Users/keanc/OneDrive/Desktop/PickleBall%20Website/docs/superpowers/specs/2026-12-30-landing-flagship-overhaul-design.md)

## Global Constraints

- Only 3 new runtime dependencies: `ogl`, `lenis`, `gsap` — all imported strictly inside `LandingPage` / `src/pages/landing/` so `index` and `AppShell` chunks gain **0 kB**.
- Preserve all `tests/unit/landing.test.tsx` contracts: no `.uppercase` class, no `.btn` / `bg-court` / `text-chalk` / `toUpperCase()` in `LandingPage.tsx`, `.brand-display` only on `numeric`, `data-animate="hero-heading"`, `data-animate="logo"`, or `aria-hidden`; every `Open PICKLE` link points to `/profiles` and `See how it works` points to `#how`.
- `prefers-reduced-motion: reduce` disables Lenis, renders `<HeroArt />` instead of WebGL RAF, shows final text/numbers immediately, and pauses marquee/beam animations.
- `npm run typecheck`, `npx vitest run tests/unit/landing.test.tsx tests/unit/ui.test.tsx`, `npm run build`, and `npm run test:build` (`precache.test.ts`, `launch-meta.test.ts`) must all pass.
- Defer `npm run visual:update` for `landing.png` until after user previews `/` vs `/classic`.

## Review Focus

1. **WebGL unavailability & context loss:** Headless/jsdom or GPU-less browsers must fall back cleanly to `<HeroArt />` with zero uncaught errors and 0 CLS (pinned in Task 3).
2. **Lenis + GSAP StrictMode unmount cleanup:** Mounting/unmounting `LandingPage` or navigating from `/` to `/profiles` must call `ctx.revert()`, `gsap.ticker.remove(tick)`, and `lenis.destroy()` so Lenis never hijacks scrolling inside the in-app PWA routes (pinned in Task 4).
3. **Classic backup integrity:** `/classic` must render the untouched original landing page, and flipping `USE_CLASSIC_LANDING = true` in `src/app/App.tsx` must restore it on `/` with zero broken imports (pinned in Task 1).
4. **Bundle isolation:** `ogl`, `lenis`, and `gsap` must not leak into `index-*.js` or `AppShell-*.js` chunks, and `tests/build/precache.test.ts` must pass (pinned in Task 5).
5. **Mobile & light-theme craft:** No horizontal overflow on 390px screens, readable contrast in both dark and `[data-theme='light']` modes, and 0 console/page errors in live Browser QA (pinned in Task 5).

---

### Task 1: Classic Landing Backup, `/classic` Route & Stack Dependencies

**Files:**
- Create: `src/pages/LandingPageClassic.tsx` (verbatim backup of current `src/pages/LandingPage.tsx`)
- Modify: `src/app/App.tsx` (add `USE_CLASSIC_LANDING = false` toggle + `/classic` lazy route)
- Modify: `package.json` (install `ogl`, `lenis`, `gsap`)
- Test: `tests/unit/landing-backup.test.tsx` (create)

**Interfaces:**
- Consumes: existing `src/pages/LandingPage.tsx` and `src/pages/landing/HeroArt.tsx`
- Produces:
  - `LandingPageClassic` exported from `src/pages/LandingPageClassic.tsx`
  - `/classic` route in `src/app/App.tsx` + `USE_CLASSIC_LANDING` 1-line rollback switch
  - `ogl`, `lenis`, `gsap` installed in `package.json`

- [ ] **Step 1: Write the failing test**

Create `tests/unit/landing-backup.test.tsx`:
- Render `<AppRoutes />` inside `<MemoryRouter initialEntries={['/classic']}>` and assert `await screen.findByRole('heading', { level: 1 })` matches `/score every rally\.\s*track every rank\./i` and `Open PICKLE` links to `/profiles`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/landing-backup.test.tsx`
Expected: FAIL (`/classic` currently falls through to `AppShell` and redirects to `/`).

- [ ] **Step 3: Copy `LandingPage.tsx` to `LandingPageClassic.tsx`, wire `/classic` + `USE_CLASSIC_LANDING` in `src/app/App.tsx`, and install `ogl`, `lenis`, `gsap`**

- Copy `src/pages/LandingPage.tsx` verbatim to `src/pages/LandingPageClassic.tsx` and rename the exported function to `LandingPageClassic`.
- In `src/app/App.tsx`, add `const USE_CLASSIC_LANDING = false`, lazy-load `LandingPageClassic`, render `USE_CLASSIC_LANDING ? <LandingPageClassic /> : <LandingPage />` on `/`, and add `<Route path="/classic" element={<LandingPageClassic />} />`.
- Run `npm install ogl lenis gsap`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/unit/landing-backup.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/pages/LandingPageClassic.tsx src/app/App.tsx package.json package-lock.json tests/unit/landing-backup.test.tsx
git commit -m "chore(landing): archive LandingPageClassic backup at /classic and install ogl, lenis, gsap"
```

---

### Task 2: Restrained Magic UI Accents (`MagicAccents.tsx`) & Landing Motion CSS

**Files:**
- Create: `src/pages/landing/MagicAccents.tsx`
- Modify: `src/index.css` (add `@keyframes` for `pk-beam-spin` and `pk-marquee` with `prefers-reduced-motion` pause)
- Test: `tests/unit/landing-accents.test.tsx` (create)

**Interfaces:**
- Consumes: `reducedMotion` from `src/pages/landing/motion.tsx` and `--pk-*` / `--color-ball` tokens
- Produces:
  - `BorderBeam` — subtle traveling `--color-ball` border highlight (at most 1 per viewport, hidden/paused under reduced motion)
  - `SpotlightCard` — pointer-tracking radial highlight via CSS vars `--mx`/`--my` mutated on DOM ref (zero React `setState` on `pointermove`)
  - `NumberTicker` — smooth numeric counter that renders final value immediately under reduced motion
  - `FeatureMarquee` — seamless horizontal capability strip, pauses on hover and renders statically under reduced motion

- [ ] **Step 1: Write the failing test**

Create `tests/unit/landing-accents.test.tsx`:
- Test `SpotlightCard` updates `--mx` and `--my` CSS custom properties on `pointermove` without throwing.
- Test `NumberTicker` renders target number immediately when `prefers-reduced-motion: reduce` is active.
- Test `FeatureMarquee` renders all provided capability labels cleanly without `.uppercase`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/landing-accents.test.tsx`
Expected: FAIL (`MagicAccents` does not exist).

- [ ] **Step 3: Implement `src/pages/landing/MagicAccents.tsx` and add reduced-motion-safe keyframes in `src/index.css`**

Keep all styling on `--pk-*` / `--color-ball` / `--color-pickle` / `--color-paddle` tokens (zero hardcoded colors, zero `.uppercase`, zero `bg-court`/`text-chalk`).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/unit/landing-accents.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/pages/landing/MagicAccents.tsx src/index.css tests/unit/landing-accents.test.tsx
git commit -m "feat(landing): add token-aligned Magic UI accents (BorderBeam, SpotlightCard, NumberTicker, FeatureMarquee)"
```

---

### Task 3: Tactile 3D WebGL2 Hero Stage (`HeroCourt3D.tsx` in `ogl`)

**Files:**
- Create: `src/pages/landing/HeroCourt3D.tsx`
- Test: `tests/unit/hero-court-3d.test.tsx` (create)

**Interfaces:**
- Consumes: `ogl` (`Renderer`, `Triangle`, `Program`, `Mesh`), `HeroArt` (fallback), `DEMO` from `src/pages/landing/demo.ts`, `reducedMotion` from `src/pages/landing/motion.tsx`
- Produces:
  - `HeroCourt3D({ pointerRef, scrollRef })` — renders the right-column `4:5` hero stage with an `ogl` WebGL2 procedural 3D raymarched perforated chartreuse pickleball (`#cff26b`), sculpted matte-carbon & paddle-orange (`#ff7a2f`) paddle, and glowing court perspective lines; clamps DPR `<= 2`, pauses RAF off-screen via `IntersectionObserver`, handles `webglcontextlost`, disposes WebGL resources on unmount, and falls back seamlessly to `<HeroArt />` when WebGL is unavailable or `prefers-reduced-motion: reduce` is active.
  - Floating Live Score & PickleRank HUD cards overlaid cleanly over the 3D stage (`pointer-events-none` on `<canvas>`).

- [ ] **Step 1: Write the failing test**

Create `tests/unit/hero-court-3d.test.tsx`:
- Review Focus #1: in jsdom (where WebGL context returns `null`) and under `prefers-reduced-motion: reduce`, render `<HeroCourt3D />` and assert it falls back cleanly to `<HeroArt />` (renders `[data-animate="hero-court"]` and `[data-animate="hero-score"]`) with zero errors and cleans up cleanly on unmount.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/hero-court-3d.test.tsx`
Expected: FAIL (`HeroCourt3D` does not exist).

- [ ] **Step 3: Implement `src/pages/landing/HeroCourt3D.tsx`**

Build a crisp fullscreen-triangle OGL raymarching shader (`precision highp float`) rendering:
- 3D perforated pickleball (sphere SDF minus icosahedral/spherical hole SDFs, chartreuse `#cff26b` albedo, recessed darker interior `#7ba328`, soft AO + crisp rim specular).
- Sculpted carbon-fiber pickleball paddle (rounded-box face SDF + cylindrical grip, `#1a1e1a` micro-textured carbon face with `#ff7a2f` edge guard).
- Perspective glowing court grid floor with kitchen line, responsive to dark vs `[data-theme='light']` via a `uLight` uniform (observed via `MutationObserver` on `document.documentElement`).
- Smoothly damped pointer tilt (`uPointer`) and scroll depth (`uScroll`) updated in RAF with delta clamping (`dt = Math.min(delta, 0.05)`), DPR `<= 2`, `IntersectionObserver` pause when off-screen, `webglcontextlost` fallback to `<HeroArt />`, and complete cleanup on unmount.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/unit/hero-court-3d.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/pages/landing/HeroCourt3D.tsx tests/unit/hero-court-3d.test.tsx
git commit -m "feat(landing): add OGL WebGL2 3D pickleball & paddle hero stage with graceful fallback"
```

---

### Task 4: Unified Lenis + GSAP ScrollTrigger Choreography & Flagship `LandingPage.tsx` Rebuild

**Files:**
- Create: `src/pages/landing/useLandingMotion.ts`
- Modify: `src/pages/landing/content.ts` (add Bento feature copy & capability marquee items)
- Modify: `src/pages/landing/demo.ts` (add tournament bracket, announcer call, VFX locker, and kudos demo snippets)
- Modify: `src/pages/LandingPage.tsx` (rebuild into the 8-band flagship showcase using `HeroCourt3D` lazy-loaded with `<HeroArt />` fallback, `useLandingMotion`, `MagicAccents`, interactive Scorer/Spectator split, and M15–M31 Bento showcase)
- Test: `tests/unit/landing.test.tsx`, `tests/unit/landing-motion.test.tsx` (create)

**Interfaces:**
- Consumes: `HeroCourt3D`, `HeroArt`, `MagicAccents`, `HowItWorks`, `lenis`, `gsap`, `gsap/ScrollTrigger`
- Produces:
  - `useLandingMotion(rootRef, scrollRef)` — initializes Lenis (`autoRaf: false`, `lerp: 0.1`, `smoothWheel: true`, `syncTouch: false`) on `gsap.ticker`, wires `ScrollTrigger.update`, intercepts `#hash` anchor clicks via `lenis.scrollTo(target, { offset: -64 })`, runs hero entrance + scrubbed tagline reveal + `ScrollTrigger.batch` bento reveals inside `gsap.context()`, and guarantees full `ctx.revert()` + `gsap.ticker.remove` + `lenis.destroy()` on unmount (Review Focus #2).
  - Updated `LandingPage` with 8 non-repetitive bands, interactive Scorer/Spectator toggle, and M15–M31 Bento cards.

- [ ] **Step 1: Write the failing test**

Create `tests/unit/landing-motion.test.tsx`:
- Render `<MemoryRouter><LandingPage /></MemoryRouter>` and assert:
  - Interactive Scorer/Spectator toggle switches between `"Live scoring"` (interactive tap-to-score button) and `"Sideline spectator"` view.
  - New M15–M31 Bento cards render (`Tournaments`, `Voice announcer`, `Visual FX & share cards`, `Kudos & hall of fame`).
  - Unmounting `LandingPage` cleanly tears down without throwing.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/landing-motion.test.tsx`
Expected: FAIL (Scorer/Spectator toggle and new Bento cards do not exist yet).

- [ ] **Step 3: Implement `useLandingMotion.ts`, extend `content.ts` & `demo.ts`, and rebuild `LandingPage.tsx`**

- Keep every existing contract from `tests/unit/landing.test.tsx` intact (sentence case, no `.uppercase`, no `.btn`/old color classes, `Open PICKLE` -> `/profiles`, `See how it works` -> `#how`).
- Lazy-load `HeroCourt3D` inside `LandingPage.tsx` with `<Suspense fallback={<HeroArt />}>`.
- Keep `#how` unpinned on desktop (`HowItWorks` component preserved with smooth GSAP entrance).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/unit/landing.test.tsx tests/unit/landing-backup.test.tsx tests/unit/landing-accents.test.tsx tests/unit/hero-court-3d.test.tsx tests/unit/landing-motion.test.tsx tests/unit/ui.test.tsx`
Expected: ALL PASS

- [ ] **Step 5: Commit**

```bash
git add src/pages/landing/useLandingMotion.ts src/pages/landing/content.ts src/pages/landing/demo.ts src/pages/LandingPage.tsx tests/unit/landing-motion.test.tsx
git commit -m "feat(landing): rebuild flagship LandingPage with OGL 3D hero, Lenis + GSAP choreography, and M15-M31 bento"
```

---

### Task 5: Build Verification, Bundle Budget Check & Live Browser QA

**Files:**
- Verify: `dist/` chunks, `tests/build/precache.test.ts`, live dev/preview server via Browser QA

- [ ] **Step 1: Run typecheck, build, and build-invariant tests**

Run: `npm run build; if ($LASTEXITCODE -eq 0) { npm run test:build }`
Expected:
- `tsc --noEmit` 0 errors.
- `index` entry chunk (`~293.59 kB`) and `AppShell` (`~534.82 kB`) unchanged (**0 kB** added from `ogl`/`lenis`/`gsap`).
- `LandingPage` + `HeroCourt3D` chunks stay within budget (`<= 75 kB` gzip combined).
- `tests/build/precache.test.ts` and `tests/build/launch-meta.test.ts` PASS (4/4).

- [ ] **Step 2: Run live Browser QA (Desktop 1440×900 + Mobile 390×844, Dark + Light, Reduced Motion, `/classic`)**

Start `vite preview` and run a Playwright/Browser QA verification checking:
- `/` renders 3D OGL hero canvas cleanly with 0 console errors and 0 page errors.
- Interactive Scorer/Spectator toggle works and increments score on click.
- No horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth`) at 390px and 1440px.
- Light theme (`[data-theme='light']`) and `prefers-reduced-motion: reduce` render cleanly.
- `/classic` renders the untouched original landing page backup.
- Navigating from `/` → `/profiles` cleanly destroys Lenis and keeps in-app scrolling native.
