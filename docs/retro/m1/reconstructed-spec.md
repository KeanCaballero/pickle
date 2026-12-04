# Reconstructed spec — M1 slice (what the code does today)

The scoring rules are documented in the header of `src/domain/scoring.ts` and
pinned by `tests/unit/scoring.test.ts`. This file lists the behaviour the rest
of the slice relies on.

## Requirements (WHEN → THEN)

- WHEN a match is started → a `matches` row, one `match_players` row per player (position 0 = starting right court) and a `MATCH_STARTED` event at seq 1 are written in one Dexie transaction.
- WHEN the scorer taps a team panel → a `RALLY_WON` event is appended with seq = last + 1, the match summary row is rebuilt from a full replay, and the UI re-renders from Dexie (live query).
- WHEN the page reloads → state is rebuilt by replaying the stored events; nothing else is persisted.
- WHEN the game is decided and the scorer confirms Finish → `MATCH_FINISHED` is appended, the row gets `status = completed` and `finished_at`, and the app navigates to match detail.
- WHEN a signed-out user opens any app route → redirect to `/profiles`.
- WHEN a PIN is entered → SHA-256(`id:pin`) is compared with the stored hash; mismatch shows "PIN didn't match".
- WHEN Supabase env vars are absent → demo banner shown, status pill reads "Saved on this device".

## Invariants

- I1 Events are append-only; undo and correction are new events.
- I2 Per match, seq is unique and gap-free locally (assigned inside a rw transaction).
- I3 The match summary row is a cache; replay of events is the truth.
- I4 Only the match's `scorer_id` sees the scoring screen (others are redirected to detail).
- I5 Marketing demo data lives only in `src/pages/landing/demo.ts`.
- I6 *(intended, not yet enforced)* Engine-ignored events are not persisted — see gap G-003.
