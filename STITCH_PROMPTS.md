# PICKLE — Google Stitch prompts

How to use:
1. Go to https://stitch.withgoogle.com and sign in.
2. Pick **Mobile** for prompts 1–8 and **Web** for prompt 9.
3. Paste **Prompt 0 (style)** first, then paste each screen prompt one at a time
   in the same project, so every screen keeps the same look.
4. If a screen drifts, reply: "Keep the PICKLE style from the first screen."

All names and numbers are demo data.

---

## Prompt 0 — Style (paste first)

```
Design system for PICKLE, a mobile-first pickleball app for a group of friends.
Feel: sporty, fresh, competitive, premium consumer sports app. Not a SaaS dashboard.

Colors:
- Background near-black charcoal #111311
- Surface #1B1E1B with 1px border #2C302C
- Primary accent lime #CFF26B (dark text on it)
- Pickle green #5DAE3B for wins
- Warm off-white #F4F1E8 for text and light sections
- Muted gray text #A3A89F
- Small orange accent #FF7A2F for LIVE, offline and rival badges

Type: very bold condensed uppercase sans-serif for headlines and big numbers
(like Archivo Condensed Black). Regular sans for body. Small monospace labels
in uppercase for metadata (MATCH #024, PICKLERANK).

Shapes: pill-shaped buttons, 14–24px rounded cards, big touch targets (min 48px).
Scores and ratings are HUGE and dominate. No gradients, no glassmorphism,
no neon glow, no emoji, no stock photos.
Bottom navigation: Home, Matches, Players, Rankings, Profile.
```

---

## Prompt 1 — Who's playing (Mobile)

```
PICKLE profile picker screen. Small "PICKLE." logo top left.
Huge headline "WHO'S PLAYING?" and subtext "Select your PICKLE profile to continue."
3-column grid of 9 player cards: round colored avatar with initial + name
(KEAN, ALEX, MARK, JAY, SAM, RIO, NINA, LEO, ALEX — note two ALEX with different avatar colors).
Bottom: dashed outline pill button "NEW PLAYER? CREATE PROFILE".
```

## Prompt 2 — PIN entry (Mobile)

```
PICKLE PIN screen. "← Not you?" top left. Large lime avatar circle "K",
small label "WELCOME BACK", huge name "KEAN". Text "Enter your 6-digit PIN",
6 dot indicators (3 filled lime). Big 3x4 numeric keypad with dark rounded keys
(1–9, 0, backspace). Lime pill button "CONTINUE" at bottom.
Small gray text: "Forgot your PIN? Ask a PICKLE admin to reset it."
```

## Prompt 3 — Create profile (Mobile)

```
PICKLE create-profile screen. Headline "CREATE YOUR PICKLE PROFILE".
Fields: Display name; pick an avatar color/emoji (row of choices);
6-digit PIN (masked) and confirm PIN; Group join code
(helper text "Ask your group admin for the code").
Lime pill button "CREATE PROFILE". No email, no password, no social login.
```

## Prompt 4 — Home (Mobile)

```
PICKLE home screen. Top: date label and small lime badge "✓ ALL SYNCED".
Huge greeting "GOOD EVENING, KEAN."
Orange banner card: "● LIVE NOW · COURT 2 — JAY + SAM vs RIO + NINA 6–4" (tap to watch).
Big lime card: "PICKLERANK · #1 OF 24" with huge number 1128 and "▲ +16".
Row of 3 small stat cards: GAMES 25, WIN RATE 72%, STREAK W3.
Last match card: "You + Alex vs Mark + Jay 11–9" with recent form chips W W L W W.
Two cards side by side: TOP RIVAL — ALEX, you lead 7–5; BEST PARTNER — JAY, 7–2 together.
Off-white pill button "+ NEW MATCH". Bottom nav with Home active.
```

## Prompt 5 — Pickle Roulette (Mobile)

```
PICKLE team roulette screen. "← Home" and label "10 HERE · 2 COURTS · DOUBLES".
Headline "PICKLE ROULETTE." Segmented toggle RANDOM / BALANCED.
Two court cards, each: "COURT 1", team average ratings,
Team A (two names) VS Team B (two names), lime button "START MATCH ON COURT 1 →".
Dashed card "SITTING OUT · NEXT ROUND IN: TESS · BEN".
Big off-white pill button with shuffle icon "RESHUFFLE".
```

## Prompt 6 — Live scoring (Mobile) — most important screen

```
PICKLE live pickleball scoring screen for doubles, side-out scoring.
Top: "← Back", "MATCH #025 · COURT 1", orange badge "OFFLINE · SAVED".
Status bar: "SERVER: ALEX (2)" and "GAME POINT" in orange.
Two giant tappable team panels stacked, each taking ~35% of the screen:
Team A (lime background, serving) "KEAN / ALEX" with enormous score 10;
Team B (dark) "MARK / JAY" with enormous score 8.
Small hint on each: "TAP WHEN A WINS THE RALLY".
Score call line "10-8-2".
Row of 4 control buttons with icons: UNDO, CORRECT, PAUSE, NOTE.
Bottom outlined pill "FINISH (AFTER GAME ENDS)". No minus button.
```

## Prompt 7 — Spectator view (Mobile)

```
PICKLE spectator screen, view-only live score. "← Home" and orange "● LIVE" badge.
"MATCH #026 · COURT 2 · WATCHING", "Scored by Jay · you're view-only".
Two huge score panels: JAY + SAM 6 (lime, serving) and RIO + NINA 4 (dark).
"SERVER: SAM (2)  6-4-2". Card "LAST RALLIES" listing 3 recent rallies with times.
Outlined pill button "TAKE OVER SCORING".
```

## Prompt 8 — Rankings and player profile (Mobile, two screens)

```
Screen A — PICKLE rankings: headline "RANKINGS", "24 PLAYERS".
List rows: rank number, avatar, name, W–L and form (WWLWW), big rating on right.
#1 KEAN 1128 row highlighted lime; ALEX 1084, NINA 1060, JAY 1041, TESS 1021, SAM 1012, MARK 996.
Section "BEST DUO (min. 3 games together)": KEAN + JAY 7–2 78%, ALEX + NINA 71%, SAM + RIO 67%.

Screen B — Player profile for KEAN: big avatar, name, "#1 · PICKLERANK 1128".
4 stat tiles: GAMES 25, W–L 18–7, WIN % 72, STREAK W3.
Tabs: RIVALS / PARTNERS / HISTORY.
Head-to-head list (opposite teams): vs ALEX 7–5 with RIVAL tag and win bar, vs MARK 6–2, vs NINA 2–3.
Partners (same team): + JAY 7–2 78%, + ALEX 4–3 57%.
Recent matches with W chips, score and rating change (+16).
```

## Prompt 9 — Landing page (Web, desktop + mobile)

```
PICKLE public landing page, one long scroll, dark charcoal with alternating
off-white sections.
Navbar: "PICKLE." logo, links HOW IT WORKS, FEATURES, lime pill "GET STARTED".
Hero: giant condensed headline "PLAY. COMPETE. IMPROVE." (COMPETE in lime),
copy "A social pickleball companion for your games, rankings, rivalries, and friends.",
buttons GET STARTED and SEE HOW IT WORKS. Right side: illustrated composition of a
top-down pickleball court in dark green, an orange paddle, a lime pickleball,
a floating off-white live score card "MATCH #024 KEAN + ALEX 11 – MARK + JAY 9",
a PickleRank card "1128 ▲ +16" with W W L W chips, and overlapping player avatars.
Sections after: "EVERY GAME COUNTS." (6 mini UI cards: Roulette → Teams → Live score
→ Result → PickleRank → Rivalry); "LIVE SCORING" with a big 11 vs 9 scoreboard;
"CLIMB THE RANKS." leaderboard table + RIVALRY card KEAN 7 – ALEX 5 + BEST DUO card;
"WATCH FROM THE SIDELINE" live spectator card and "PLAY WITHOUT WORRY" offline states
(OFFLINE / SYNCING / ALL SYNCED);
"HOW IT WORKS" numbered 01–04; final CTA "READY TO PICKLE?" and footer.
```
