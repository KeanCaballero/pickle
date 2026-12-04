# Supabase backend

Status (2026-12-05), project `akigjduhvcqgvqlylcic` (Kean'Dev):

- [x] Project was empty (no tables, no migrations) before applying.
- [x] Applied `20261204175412_initial_schema` and `20261204175458_private_helpers`.
- [x] Advisors: only `take_over_scoring` is flagged (callable SECURITY DEFINER)
      — intended: it is an RPC and checks auth.uid() + roster membership.
- [x] RLS checked as `anon` (denied) and as a signed-in non-member (0 rows,
      inserts denied 42501, take-over denied).
- [x] Deployed `create-profile` (verify_jwt off — guarded by JOIN_CODE) and
      `reset-pin` (verify_jwt on). Both answer; sign-up is off until JOIN_CODE is set.
- [ ] Steps 3, 4, 6 and 7 below — dashboard only.

Order of operations:

1. **Check the project is empty** (`list_tables` on `public`). Done.
2. **Apply** the migrations in `migrations/` in order. Done.
3. **Auth settings** (Dashboard → Authentication):
   - Turn **off** "Allow new users to sign up" and **off** anonymous sign-ins.
     Profiles are created only by `create-profile`; RLS also requires a
     `players` row (`private.is_member()`), so this is the second layer.
   - Keep the minimum password length at 6 or lower (PINs are 6 digits).
   - Leave **leaked-password protection off**: it would reject common PINs
     such as `123456`.
4. **Secrets** for Edge Functions: `JOIN_CODE` (long, random — the function has
   no rate limit of its own) and `ALLOWED_ORIGINS` (comma-separated, e.g.
   `https://your-app.vercel.app,http://localhost:5173`).
5. **Deploy** `functions/create-profile` and `functions/reset-pin`. Done.
6. **Smoke test first**: one `create-profile` call. It confirms the auth server
   accepts the hidden `<id>@pickle.invalid` address; if not, change
   `hiddenEmail()` in `functions/_shared/http.ts` (the only place it lives —
   the client uses the same format for sign-in).
7. Create your own profile in the app, then run `first-admin.sql` with your id.

## Known risks (accepted for a 30-player group)

- A 6-digit PIN is guessable at whatever rate Supabase Auth's per-IP sign-in
  limit allows, and player ids are visible to every member.
- The service-role key exists only as a platform secret inside Edge
  Functions. It is never a `VITE_` variable and never in frontend code.
- Free projects pause after a week without traffic; the app keeps working
  offline and syncs once the project is resumed.
