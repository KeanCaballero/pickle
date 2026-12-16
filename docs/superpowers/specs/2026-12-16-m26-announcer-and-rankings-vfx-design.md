# M26 — AAA Courtside Announcer & Top-10 Rankings VFX Flex

## Goals
1. **AAA Courtside Announcer & Web Audio SFX** across Live Scoring, Pickle Roulette, and Tournaments:
   - Three selectable announcer styles: `referee` (clean official calls, backwards-compatible default), `hype` (arena energy for deuce, Golden Pickle shutouts, 4+ point streaks, comebacks, finals, and champions), and `chill` (relaxed friendly court calls).
   - Pure Web Audio API synthesized court SFX (`point`, `sideout`, `gamepoint`, `whistle`, `fanfare`, `roulette`) — zero external audio assets, works 100% offline.
   - Sleek `AnnouncerSheet` with ON/OFF toggle, SFX toggle, personality selector, device system voice picker, speaking speed (`0.85x–1.25x`), and "Test on speaker" button.
   - Integrated into `ScorePage` (live rallies + streak/comeback detection), `RoulettePage` (court callout button + auto-announce when enabled), and `TournamentPage` (on-court match callouts + champion fanfare).
2. **Top-10 Rankings VFX Banner Flex (Zero-Lag, Light & Dark Mode AAA)**:
   - Top 10 ranked players (`rank <= 10`) flex their equipped `ParticleOverlay` VFX live inside their leaderboard row (`compact` mode: `IntersectionObserver` auto-pause off-screen + ~30fps cap + reduced particle count for silky performance).
   - Rows `#11+` never mount a `<canvas>`.
   - Rank `#1` displays a gold Crown badge and prestige frame instead of flat neon green so `#1`'s Mythic VFX shines at full clarity.
   - Equipped VFX synced via `usePlayersFxProfiles` (local Dexie + `localStorage` + batch Supabase `players.equipped_fx` fetch for Overall rankings), with clean rarity aura fallback when no custom VFX is equipped.
   - Both light mode and dark mode maintain WCAG AA contrast via a dedicated dark VFX backdrop scrim inside VFX-bearing rows so additive particles glow vibrantly in both themes.
