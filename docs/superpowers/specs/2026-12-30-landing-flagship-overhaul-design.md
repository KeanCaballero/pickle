# PICKLE — Flagship Landing Page Overhaul (Track 2) Design

**Date:** 2026-12-30
**Branch:** `deploy/ui-polish-main`
**Status:** Approved
**Track:** 2 of 2 (follows Track 1 Performance & Speed Pass, which isolated `LandingPage` into its own lazy chunk)

---

## 1. Intent & Why

The current public landing page (`src/pages/LandingPage.tsx`) is clean and disciplined, but feels "safe and flat": the hero uses basic 2D SVGs, 10 stacked sections rely on binary `IntersectionObserver` fades with repeated scoreboard previews, and the copy misses the flagship features shipped in M15–M31 (Tournaments, Courtside Voice Announcer, Pro VFX Locker & Share Cards, Kudos, Hall of Fame).

Track 2 transforms `LandingPage` into a **memorable, tactile, 60fps flagship showcase** that amazes visitors in the first 5 seconds using the user's global web stack (`ogl`, `lenis`, `gsap` + `ScrollTrigger`, Magic UI presentation accents, and Browser QA) — while keeping the 21 in-app court-side PWA screens 100% untouched and preserving a full instant-rollback backup of the classic landing page.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Unforgettable first 5 seconds:** Replace the flat 2D hero illustration with a real-time WebGL2 **3D tactile pickleball + carbon-fiber paddle over glowing court lines** built in `ogl` (~15 kB gzip) that responds fluidly to pointer movement and scroll depth, paired with floating live score & PickleRank HUD cards.
- **Zero-jank scroll choreography:** Pair `lenis` (`autoRaf: false`, `syncTouch: false` for native mobile inertia) with `gsap` + `ScrollTrigger` on a single `gsap.ticker` loop, driving a scrubbed kinetic tagline reveal, batched bento card entrances, and a smooth 4-step "Night at the Courts" narrative.
- **Showcase the full modern product (M1–M31):** Tighten the repetitive vertical sections (combine Live Scoring + Sideline Spectator into one interactive split showcase) and add a high-craft **Feature Bento** highlighting Tournaments (Round Robin / Single & Double Elim), Courtside Voice Announcer, Pro VFX Locker & Share Cards, Kudos, and Group Hall of Fame — using restrained Magic UI presentation patterns (`BorderBeam`, `SpotlightCard`, `NumberTicker`, `Marquee`) mapped strictly to PICKLE's `--pk-*` tokens.
- **Instant rollback backup of the classic landing page:** Preserve the entire pre-overhaul landing page verbatim as `src/pages/LandingPageClassic.tsx` (reusing existing `HeroArt.tsx`), routed at `/classic` for side-by-side comparison, with a single-line toggle in `src/app/App.tsx` so reverting takes 1 line (or 1 git revert).
- **Strict accessibility & performance parity:** Full `prefers-reduced-motion: reduce` support (disables Lenis, pauses/falls back 3D canvas to crisp static court art, shows final text immediately), dark & light theme compatibility (`[data-theme='light']`), zero horizontal overflow on 390px phones, and zero console errors verified in Browser QA.

### Non-Goals
- **No changes to any of the 21 in-app PWA screens** (`/home`, `/play`, `/matches`, `/groups`, `/rankings`, `/me`, `/tournaments`, etc.).
- **No full Three.js / R3F / Framer Motion / Anime.js bloat:** We intentionally use **OGL** (not Three.js + R3F) and **GSAP** (not GSAP + Anime.js + Framer Motion) so we don't ship competing animation engines or bloat the PWA precache.
- **No new backend/Supabase changes or mock-data rewrites** beyond extending `src/pages/landing/demo.ts` and `content.ts` with marketing copy for the newer features.

### Anti-Goals (Failure Conditions)
- Laggy scroll or dropped frames on mobile or mid-range laptops (DPR must be clamped to `<= 2`, off-screen WebGL canvas must pause via `IntersectionObserver`, and zero React `setState` calls inside RAF loops).
- Breaking existing landing/app unit tests (`tests/unit/landing.test.tsx`, `tests/unit/ui.test.tsx`) or build invariants (`tests/build/precache.test.ts`, `tests/build/launch-meta.test.ts`).
- Visual clutter ("AI slop"): never stack multiple Magic UI effects in the same viewport; stick strictly to PICKLE's court palette (`#111311`, `#cff26b`, `#5dae3b`, `#ff7a2f`, `Archivo Variable`) and `--pk-*` tokens.
- Losing or overwriting the classic landing page backup.

---

## 3. Constraints

- **Allowed new dependencies:** `ogl`, `lenis`, `gsap` (only these 3 lightweight packages — all lazy-loaded strictly inside the `LandingPage` chunk so `index` and `AppShell` gain **0 kB**).
- **Bundle budget:** Total added gzipped weight across `LandingPage` + its lazy 3D sub-chunk must stay lean (target `<= 75 kB` gzip combined for `ogl` + `lenis` + `gsap` + landing code), and `tests/build/precache.test.ts` must continue to pass.
- **WebGL safety:** Must gracefully fall back to static `HeroArt` when WebGL2/WebGL is unavailable (including jsdom unit tests and headless environments without GPU) or when `prefers-reduced-motion: reduce` is enabled.
- **Theme safety:** Every new visual accent (`BorderBeam`, `SpotlightCard`, 3D court shader background/lighting) must look crisp in both dark (default) and `[data-theme='light']` modes.

---

## 4. Approaches Considered

| Approach | Summary | Trade-offs | Decision |
|---|---|---|---|
| **Direction 1 — Tactile 3D Court Hero + Kinetic Story (`ogl` + `gsap` + `lenis`)** | Real-time WebGL2 3D pickleball & carbon paddle hero in `ogl` (~15 kB gzip) + single-loop `gsap` ScrollTrigger + `lenis` (desktop smooth wheel, native mobile touch) + token-aligned Magic UI accents + classic backup at `/classic`. | Leanest 3D/motion stack, 60fps on mobile & desktop, keeps PWA precache small, zero competing animation engines. | **Selected by user** |
| **Direction 2 — Full-Screen Scroll-Scrubbed 3D Court Journey (`three` + `@react-three/fiber`)** | Pinned Three.js/R3F camera flying through a full 3D court across sections. | High theatricality on desktop, but adds ~200 kB+ gzip to PWA precache and risks mobile Safari jank/context loss. | Not selected |

---

## 5. Detailed Design

### 5.1 Classic Backup & Instant Rollback
- Copy current `src/pages/LandingPage.tsx` verbatim to `src/pages/LandingPageClassic.tsx` (exporting `LandingPageClassic`) before modifying `LandingPage.tsx`.
- Keep existing `src/pages/landing/HeroArt.tsx` untouched — it serves both `LandingPageClassic` and the reduced-motion / no-WebGL fallback for the new hero!
- In `src/app/App.tsx`:
  - Add a lazy route `/classic` rendering `LandingPageClassic` so the user can compare old vs new side-by-side anytime.
  - Keep a top-level constant `const USE_CLASSIC_LANDING = false` controlling `/` so switching back to the classic landing page is a 1-line edit.

### 5.2 Tactile 3D Hero (`src/pages/landing/HeroCourt3D.tsx`)
- **Stage placement *(builder call settled here)*:** `HeroCourt3D` occupies the exact right-column `4:5` hero slot (`lg:grid-cols-[1.08fr_1fr]`, mobile compact banner height) as a 0-CLS drop-in for `<HeroArt />`, keeping left-column headline/CTA contrast clean in both dark and light themes. The `<canvas>` itself is `pointer-events-none` while pointer coordinates are read from the hero `<section>` so moving the cursor anywhere over the hero tilts the 3D ball and paddle smoothly.
- **Lazy-loaded** inside `LandingPage` via `React.lazy` with `<HeroArt />` as the `<Suspense>` fallback (0 CLS, instant first paint, works seamlessly in jsdom and reduced-motion!).
- **Visual composition (OGL WebGL2 fragment shader / procedural raymarched or instanced 3D scene):**
  - A crisp, tactile **3D perforated chartreuse pickleball** (`#cff26b` with true 3D recessed holes, soft ambient occlusion, and rim specular highlight) gently hovering and rotating beside a sculpted **matte-carbon & paddle-orange (`#ff7a2f`) pickleball paddle** over a subtle perspective-grid court plane with glowing kitchen/baseline lines.
  - **Interaction:** Smooth damped pointer parallax (`uPointer` uniform lerped in RAF, never React state) + scroll tilt (`uScroll` driven by Lenis/window scroll).
  - **Performance & lifecycle:**
    - `dpr` clamped to `Math.min(window.devicePixelRatio || 1, 2)`.
    - `IntersectionObserver` pauses the RAF loop whenever the hero leaves the viewport.
    - `webglcontextlost` listener gracefully switches to `<HeroArt />` fallback.
    - Full WebGL teardown on unmount (`cancelAnimationFrame`, remove listeners, `loseContext()`).
    - Respects `prefers-reduced-motion: reduce` (renders `<HeroArt />` directly without starting RAF).
- **Floating HUD overlays** (preserving the familiar PICKLE identity):
  - Crisp **Live Match Card** (ticking score + server badge) and **PickleRank Card** (`NumberTicker` + W/L form strip) positioned with subtle scroll parallax over the 3D stage, `pointer-events-none` on the canvas so CTAs and scroll are never blocked.

### 5.3 Smooth Scroll & GSAP Choreography (`src/pages/landing/useLandingMotion.ts`)
- Single unified RAF loop when `!reducedMotion()`:
  - Initialize `Lenis({ autoRaf: false, lerp: 0.1, smoothWheel: true, syncTouch: false })`.
  - Wire `lenis.on('scroll', ScrollTrigger.update)` and drive `lenis.raf(time * 1000)` inside `gsap.ticker.add(tick)` with `gsap.ticker.lagSmoothing(0)`.
  - Intercept in-page `#how`, `#features`, `#faq` anchor clicks to call `lenis.scrollTo(target, { offset: -64 })`.
- Wrap all GSAP animations inside `gsap.context(() => { ... }, rootRef)` for guaranteed React 19 StrictMode cleanup (`ctx.revert()` + `lenis.destroy()` + `gsap.ticker.remove(tick)`).
- Choreographed moments (GPU transforms & opacity only):
  1. **Hero entrance:** Staggered kinetic clip/translate reveal for the `<h1>` lines, subtitle, CTA buttons, and HUD cards.
  2. **Scroll-scrubbed Tagline Reveal:** Words smoothly transition from muted (`opacity: 0.22`) to full chalk (`opacity: 1`) scrubbed directly to scroll progress (`ScrollTrigger` `scrub: 0.6`).
  3. **Batched Bento & Feature Cards:** `ScrollTrigger.batch('[data-bento-card]', { onEnter: ... })` crisp staggered entrance.
  4. **How It Works 4-Step Rail *(builder call settled here)*:** Keep `#how` **unpinned** on desktop (no 1600px scroll-jacking tunnel before `#faq`): use GSAP ScrollTrigger staggered entrance + smooth timed/click step progression on desktop, and vertical scroll-scrubbed rail progression on mobile/tablet.

### 5.4 Restrained Magic UI Accents (`src/pages/landing/MagicAccents.tsx`)
Lightweight, zero-extra-dependency React + Tailwind components styled with PICKLE's `--pk-*` tokens:
- **`BorderBeam`:** Subtle traveling chartreuse (`--color-ball`) conic/linear border highlight on the primary featured bento card (at most 1 per viewport; paused under reduced motion).
- **`SpotlightCard`:** Pointer-tracking radial surface sheen using CSS custom properties (`--mx`, `--my`) updated via ref (zero React re-renders on `pointermove`).
- **`NumberTicker`:** Smooth GSAP/RAF numeric counter for PickleRank (`1284`), win rates, and deltas (shows final value immediately under reduced motion).
- **`FeatureMarquee`:** Subtle horizontal ticker strip of real PICKLE capabilities (Side-out 0-0-2 · Pickle Roulette · Double Elim Tournaments · Voice Announcer · 27 Pro VFX · Offline PWA · Share Cards · Kudos · Hall of Fame), paused on hover and static under reduced motion.

### 5.5 Tightened Page Structure & Updated Product Story (`LandingPage.tsx`)
Keep the page crisp, non-repetitive, and scannable (8 focused bands instead of 10 repetitive ones):
1. **Sticky Navbar:** Logo, `Features`, `How it works`, `FAQ`, `Open PICKLE` CTA (plus mobile drawer).
2. **Flagship Hero:** Kinetic headline (`Score every rally. Track every rank.`), subtitle, `Open PICKLE` + `See how it works` CTAs, and the **3D OGL Hero Stage** + floating Live Score & PickleRank HUDs.
3. **Scroll-Scrubbed Tagline + Capability Marquee:** Kinetic word-by-word reveal + subtle `FeatureMarquee`.
4. **Flagship Bento Grid (`#features` — "Everything from first serve to season crown."):** Asymmetric bento combining the core loop (Roulette, Live Score, PickleRank, Rivalry) with the M15–M31 standouts (**Tournaments** with Round Robin / Double Elim bracket mini-preview, **Courtside Voice Announcer** waveform preview, **Pro VFX Locker & Share Cards** shimmer preview, and **Kudos & Hall of Fame**).
5. **Live Scoring + Sideline Spectator (Unified Interactive Split):** One high-craft light/contrast showcase with an interactive **Scorer / Spectator** toggle (eliminating the old duplicate scoreboard sections!) so visitors can tap to score a rally or flip to the live sideline phone view.
6. **Climb the Ranks + Rivalry Story:** Interactive PickleRank leaderboard + Rivalry / Best Duo head-to-head showcase + Offline-First sync strip.
7. **How It Works (`#how`):** Existing 4-step interactive previews upgraded with smooth GSAP scroll-linked rail progression.
8. **FAQ (`#faq`) + Final CTA + Footer:** Clean accordion, kinetic CTA, and footer (matching existing tests & landmarks).

---

## 6. What’s Left to the Builder

- Exact GLSL shader math for the 3D pickleball perforations, paddle bevel, and perspective court grid in `HeroCourt3D.tsx` (must render cleanly at 60fps with crisp edges in both dark and light themes).
- Exact copy refinements in `src/pages/landing/content.ts` and `demo.ts` for the new Bento cards while keeping all existing tested strings (`Score every rally.`, `Track every rank.`, `Open PICKLE`, `How it works`, `Features`, `Questions.`) intact.
- Exact `ScrollTrigger` start/end offsets and responsive breakpoints so mobile (390px), tablet (768px), and desktop (1440px) feel natural without horizontal overflow.

---

## 7. Verification Plan

1. **Unit & build checks:**
   - `npm run typecheck` (0 errors)
   - `npx vitest run tests/unit/landing.test.tsx tests/unit/ui.test.tsx` (all existing landing/routing assertions pass, plus new tests verifying `/classic` backup route renders and `HeroCourt3D` falls back cleanly when WebGL is unavailable or `prefers-reduced-motion` is set)
   - `npm run build` + `npm run test:build` (`precache.test.ts` and `launch-meta.test.ts` pass; verify `index` and `AppShell` chunk sizes did not increase!)
2. **Browser QA (Playwright / live browser check):**
   - Inspect `/` on Desktop (1440×900) and Mobile (390×844) in both dark and light themes + `prefers-reduced-motion: reduce`.
   - Verify 0 console errors, 0 uncaught page errors, 0 horizontal overflow (`scrollWidth <= clientWidth`), interactive Scorer/Spectator toggle works, `/classic` renders the untouched original landing page, and smooth scroll + 3D canvas run cleanly.
   - *(Builder call settled here)* Defer updating committed `tests/visual/__screens__/*/landing.png` baselines (`npm run visual:update`) until after you preview `/` vs `/classic` and confirm you want to keep the new design.
