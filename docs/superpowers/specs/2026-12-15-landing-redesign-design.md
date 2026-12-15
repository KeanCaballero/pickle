# Landing page redesign: plan

Branch: `feat/landing-redesign` (from `main`). Scope: `src/pages/LandingPage.tsx`,
`src/pages/landing/*`, landing styles in `src/index.css`, meta in `index.html`.
Nothing else in the app changes. No new packages.

## Audience and goal

Nearly every visitor is on a phone or tablet, usually sent a link by a friend in
their group. One action: **Get started** (`/profiles`, sign in by name + PIN, or
create a profile). Secondary: **See how it works** (`#how`).

## Audit (live site, 375px)

1. Hero art is pushed below the fold; the score card is clipped on the left.
2. Feature cards are a sideways carousel at 72% width: a half card shows, each
   card is mostly empty, the Teams card text is cut off.
3. Sections are a heading plus one line. Rivalry and Best duo numbers are not
   explained. How it works is four titles with no explanation.
4. Live scoring digits (7rem) dominate the section on a phone.
5. No FAQ. Footer is one line plus one link.
6. Motion is only the floating ball, the tagline reveal and the spectator tick.

## Facts the copy may use (checked in code)

| Topic | What is true | Source |
|---|---|---|
| PickleRank | Elo. Everyone starts at 1000. Beat a stronger team, gain more. Singles and doubles share one rating. Recomputed from all completed matches, so a late sync lands in the right order. | `src/domain/rating.ts` |
| Roulette | Random or Balanced (by rating, avoids recent partners). Rolling court queue: people who waited play next, nobody sits out twice in a row when avoidable. | `src/domain/roulette.ts` |
| Scoring | Side-out scoring to 11, win by 2. Doubles start 0-0-2, server #1 / #2 rotation, call shown as "4-2-1". Singles supported. Undo. | `src/domain/scoring.ts` |
| Spectating | Open a live match; the score updates live. Shows who is scoring. Another player can take over scoring. | `MatchDetailPage.tsx`, `sync/liveMatch.ts` |
| Offline | Points save on the device first and upload when back online, retrying with backoff. Screens show the last copy when there is no signal. | `sync/engine.ts`, `sync/overall.ts` |
| Joining | Groups are joined from a shared link or QR code; sign in with name + PIN. | `JoinPage.tsx`, `ProfilesPage.tsx` |
| Turn alerts | `/alerts` guide exists. | `AlertsGuidePage.tsx` |

Not claimed anywhere: rally scoring, chat, payments, public leagues, app store apps.
No privacy or terms routes exist, so the footer does not link to them.

## Page order

1. Nav (sticky, slim; mobile menu animates; active section highlighted)
2. Hero: PLAY. COMPETE. IMPROVE. + clearer subline + Get started / See how it works,
   art sized so CTA **and** a product glimpse fit the first phone screen
3. Tagline reveal (kept)
4. Features "Every game counts." six cards, each with a working mini preview
5. Live scoring (explain 0-0-2 and the call)
6. Climb the ranks (explain PickleRank in one plain sentence)
7. Every game creates a story (label what Rivalry and Best duo count)
8. Watch from the sideline
9. Play without worry (Offline → Syncing → All synced as one animated sequence)
10. How it works (four steps, each with a one line explanation)
11. FAQ (6 questions, native `<details>`, answers from the table above)
12. Final CTA "Ready to pickle?"
13. Footer: brand, Navigation (How it works, Features, Get started), Help (Turn alerts guide), © 2026 PICKLE

## Draft copy

- Hero subline: "Score your games, track every rating, and settle every rivalry with your pickleball crew. All from your phone, right at the court."
- How it works:
  1. **Select your friends.** Tick who showed up today.
  2. **Build your teams.** Pick them yourself or let Roulette balance them by rating.
  3. **Play the match.** One tap per rally. PICKLE calls the score and the server.
  4. **Watch your ranking change.** Your PickleRank moves the moment the match ends.

## Motion rules (one system)

- CSS + IntersectionObserver only. No GSAP or Motion package.
- Tokens added to `index.css`: `--ease-out: cubic-bezier(0.23,1,0.32,1)`,
  reuse existing `cubic-bezier(0.32,0.72,0,1)` as `--ease-drawer`.
- Reveals: `opacity` + `translateY(24px)`, 600ms, 60ms stagger. No blur (costly on phones).
- Hidden start state applies only after JS adds `.js-reveal` to `<html>`, so content
  never stays invisible (Playwright full-page screenshots stay correct).
- Counters (PickleRank 1000 → 1128, rivalry bar fill, score ticks) run once on view.
- Hover motion gated by `(hover:hover) and (pointer:fine)`; touch gets `:active` scale.
- `prefers-reduced-motion`: no movement, values shown final, opacity only.

## Responsive targets

390 / 768 / 1440 / 1920. Mobile is designed first; tablet gets 2 columns; desktop
keeps the current two column hero.

## Tests affected

- `tests/e2e/motion.spec.ts` visits `/`: re-check after the change.
- `tests/visual/screens.spec.ts`: run `npm run visual`, then `visual:update` for the landing.
- New: unit test that FAQ and footer render and every footer link resolves to a real route.

## Open choice

Pick a direction from the mockups (`docs/superpowers/mockups/2026-12-15-landing-directions.html`).
