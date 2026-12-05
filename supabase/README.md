# Supabase backend

Beginner walkthrough: [../SETUP.md](../SETUP.md).

Project `akigjduhvcqgvqlylcic` (Kean'Dev). Groups design:
`docs/superpowers/specs/2026-12-05-groups-design.md`.

## Status (2026-12-05)

- [x] Migrations applied: `initial_schema`, `private_helpers`, `groups`.
- [x] M3 migration `m3_takeback_realtime` applied (organizer takes a court back; realtime on `matches` + `match_events`).
- [x] M4 migration `m4_shared_roulette` applied (shared Roulette sessions; organizer may take over any court in the group).
- [x] `tests/roulette.sql` passes (and `tests/takeover.sql` still passes).
- [x] `admin-edit-player` deployed (verify_jwt on); refuses non-admins.
- [x] `tests/takeover.sql` passes (player on court / organizer may take over; bystander and finished match refused).
- [x] `tests/groups.sql` passes (run with `execute_sql`; it rolls back).
- [x] Secret `PIN_PEPPER` set.
- [ ] Delete the `JOIN_CODE` secret (dashboard — Kean).
- [x] Functions deployed (list below).
- [ ] Delete the old `list-profiles` and `invite-code` functions (dashboard — Kean).
- [x] Smoke test: 5 wrong PINs → 423 locked; 20 sign-ins in a row → no 429.
- [x] Two-player round trip through the API: profiles, start/join group
  (wrong code 403), a full match, overall + group ratings, history with
  group name and delta, leave group (last host 409). Test data deleted.

## Setup, in order

1. **Migrations** in `migrations/`, in order.
2. **Auth settings** (Dashboard → Authentication):
   - **Off**: "Allow new users to sign up" and anonymous sign-ins. Profiles
     are created only by `create-profile`.
   - Minimum password length: leave the default. Auth passwords are a
     64-character HMAC, never the PIN itself.
   - Leaked-password protection can stay off (passwords are random hex).
3. **Secrets** (Edge Functions → Secrets):
   - `PIN_PEPPER` — long and random (32+ characters). Auth password =
     HMAC-SHA256(PIN_PEPPER, "player-id:pin"). **Changing it signs everyone
     out for good** (their PINs stop matching) — set it once.
   - `ALLOWED_ORIGINS` — comma-separated, e.g.
     `https://your-app.vercel.app,http://localhost:5173`.
   - `JOIN_CODE` is no longer used: delete it.
4. **Deploy** the functions:

   | Function | verify_jwt | Does |
   |---|---|---|
   | `create-profile` | off | name + avatar + PIN → player and Auth user |
   | `sign-in` | off | PIN check with a lock (5 wrong → 15 min), returns a session |
   | `find-players` | off | sign-in search by name, with group names |
   | `reset-pin` | on | app admins reset a player's PIN (also clears the lock) |
   | `admin-edit-player` | on | app admins change a player's name or avatar |
   | `create-group` | on | start a group, returns its code |
   | `join-group` | on | join with a code (10 wrong codes an hour, then wait) |
   | `manage-group` | on | rename, reset code, remove member, make host, leave |
   | `recompute-ratings` | on | rebuilds overall + group ratings when matches changed |

   `list-profiles` and `invite-code` belong to the old single-group design:
   delete them.
5. **Smoke test**: on a throwaway profile, 5 wrong PINs → the 6th answers 423
   with `retry_after_sec`; then about 20 correct sign-ins in a row should not
   hit Auth's rate limit (all password sign-ins now come from the function).
6. Create your own profile in the app, then run `first-admin.sql` with your id.

## Known risks (accepted for a small app)

- A 6-digit PIN has a million values; the lock allows 5 tries per 15 minutes
  per player, so guessing one PIN takes years, but a short PIN is still a
  short PIN. Players choose their own.
- Player names and match history are public to signed-in players (by design:
  "every match is public"). Group codes are visible only to members.
- The service-role key and `PIN_PEPPER` exist only as platform secrets inside
  Edge Functions — never a `VITE_` variable, never in frontend code.
- Free projects pause after a week without traffic; the app keeps working
  offline and syncs once the project is resumed.
