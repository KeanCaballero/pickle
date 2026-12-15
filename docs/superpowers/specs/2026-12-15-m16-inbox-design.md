# M16: In-App Inbox — Design Specification

**Date:** 2026-12-15  
**Branch:** `feat/m16-inbox`  
**Worktree:** `pickle-m16`

## 1. Context & Goal

M12 introduced `/activity`, a 30-day group log (`All` / `For you`) with a single "last opened" timestamp (`useSeen`). M7 introduced Web Push and an ephemeral in-app alert banner. Neither provides a persistent personal inbox with per-item read/dismissed state for items directed at the signed-in player.

M16 adds a **local-first In-App Inbox** (`/inbox`) derived from existing synced Dexie/React data with zero new Supabase tables or migrations.

## 2. Inbox Items & Rules

`src/domain/inbox.ts` builds personal `InboxItem`s from:
1. **Unanswered upcoming games** (`game_invite`, actionable): upcoming group games you haven't RSVPed to yet (`forYou`).
2. **Cancelled games you answered** (`game_cancelled`): games you marked Going or Maybe that were cancelled.
3. **Tournament matches called for you** (`tournament_call`, actionable): active tournament fixtures on a court where you are on Team A or Team B.
4. **Live matches you're in** (`live_match`, actionable): active/paused matches where you are on the roster or scorer.
5. **Earned badges** (`badge_earned`): badges earned in the last 30 days.
6. **Personal match results** (`match_result`): completed matches you played in.
7. **Tournament wins** (`tournament_win`): tournaments where you are a champion.

### Per-item State
- Persisted locally per player (`pickle.inbox.v1.<playerId>`): `readIds` and `dismissedIds`.
- **Mark read**: marks a single item read (also automatically marked read when its action link is clicked).
- **Mark all read**: marks all current inbox items read.
- **Dismiss**: hides an item from the inbox.
- **Filter**: `All` vs `Unread`.

## 3. Navigation & Entry Points

- Route `/inbox` in `src/app/AppShell.tsx` (lazy-loaded `InboxPage`).
- `ActivityPage.tsx` includes an `Inbox` button (with unread count when `> 0`) in its `PageHeader` action slot.
- `HomePage.tsx` keeps `<ActivityBell />` unchanged so existing M12 tests and visual snapshots remain intact.

## 4. Testing Strategy (TDD)

- `tests/unit/inbox.test.ts`: item derivation, actionable ordering, read/unread state, mark all read, dismiss, filter (`all` / `unread`), empty input.
- `tests/unit/inbox-ui.test.tsx`: `/inbox` rendering, filtering to Unread, marking single item read, marking all read, dismissing an item, and navigating from `/activity` to `/inbox`.
