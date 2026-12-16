# PICKLE — Production Readiness & Deployment Verification

This document tracks PICKLE's production architecture, automated verification matrix, and deployment checklist (updated through **M30**).

## 1. Architecture Summary
- **Client-first PWA:** React 19, TypeScript, Vite, Tailwind CSS v4, Dexie (IndexedDB), Workbox Service Worker.
- **Backend & Realtime:** Supabase Postgres (with Row-Level Security), Supabase Realtime (ref-counted singleton channels with `crypto.randomUUID()` suffixes), and Supabase Edge Functions (`auth`, `push-dispatch`, `admin-ops`).
- **Zero-schema analytics & cosmetics:** Achievements (18 badges), Profile VFX (27 Canvas skins), Kudos, Rivalries, Share Cards (client-side PNG export), Match Replay & Momentum Timeline, Weekly Player Recap, Group Hall of Fame, and Monthly Challenges all derive purely from existing event-sourced match & player records.

## 2. Deployment Checklist
1. **Environment Variables (Vercel):**
   - `VITE_SUPABASE_URL` — Supabase project URL.
   - `VITE_SUPABASE_ANON_KEY` — Supabase publishable/anon key.
   - `VITE_VAPID_PUBLIC_KEY` — Web Push VAPID public key (optional; push alerts gracefully degrade if omitted).
2. **Supabase Migrations & Edge Functions:**
   - Apply all migrations under `supabase/migrations/` in chronological order (`supabase db push` or Supabase Dashboard/MCP).
   - Verify Edge Function secrets (`PIN_PEPPER`, `ALLOWED_ORIGINS`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`).
   - Deploy Edge Functions (`auth`, `push-dispatch`, `admin-ops`) with `verify_jwt: false` where custom session tokens are verified in-function.
3. **Pre-release Verification Commands:**
   ```bash
   npm run typecheck
   npm test
   npm run build
   npm run test:build
   npm run visual
   ```
   When `.env.e2e.local` is configured against a staging/sandbox Supabase project:
   ```bash
   npm run e2e
   ```

## 3. Security & Privacy Guarantees
- 6-digit PINs are hashed server-side with `PIN_PEPPER`; plaintext PINs and hashes are never returned to clients or included in JSON data exports.
- JSON Data Export (`src/domain/privacy.ts`) explicitly strips `pin`, `pin_hash`, and private `join_code` fields.
- Offline-first writes queue locally in Dexie and synchronize cleanly without double-counting completed matches.
