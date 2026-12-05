# Set up PICKLE from scratch

A step-by-step guide for running your own copy of PICKLE: a Supabase project
for the data, and Vercel for the website. No coding needed, about 30 minutes.
You'll copy a few values between websites; keep a notes app open.

> Just want to try it? Run `npm install` then `npm run dev` with no `.env`
> file. That's **demo mode**: everything stays in your browser and the PIN
> login is not secure. Fine for a look around, not for your group.

## 1. Get the code

1. Install [Node.js](https://nodejs.org) 22 or newer and [Git](https://git-scm.com).
2. Fork or clone this repository, then in a terminal inside the folder:

   ```bash
   npm install
   ```

## 2. Create the Supabase project

1. Sign up at [supabase.com](https://supabase.com) and click **New project**.
   Pick a region near your group, choose a strong database password and save it.
2. When it's ready, open **Project Settings → API Keys**. Note down:
   - the **Project URL** (looks like `https://abcd1234.supabase.co`)
   - the **publishable key** (starts with `sb_publishable_`)
   - the **secret / service-role key**. Treat it like a password: it never goes
     in the website, in `VITE_` settings, or in chat.

## 3. Create the tables

In Supabase open **SQL Editor**. For each file in `supabase/migrations/`, in
name order (oldest first), paste the whole file and click **Run**:

1. `20261204175412_initial_schema.sql`
2. `20261204175458_private_helpers.sql`
3. `20261205010000_group_membership.sql`
4. `20261205120000_groups.sql`
5. `20261205200000_m3_takeback_realtime.sql`

Each should end with "Success". To check the tables and security rules, paste
`supabase/tests/groups.sql` and run it: it tests everything, then undoes itself.

## 4. Turn off normal sign-ups

**Authentication → Sign In / Providers**: turn **off** "Allow new users to sign
up" and anonymous sign-ins. Players are created only by PICKLE's own
`create-profile` function.

## 5. Set the secrets

**Edge Functions → Secrets**, add:

| Name | Value |
|---|---|
| `PIN_PEPPER` | A long random string (32+ characters). **Set it once and never change it**: changing it makes every PIN stop working. |
| `ALLOWED_ORIGINS` | The web addresses allowed to call the functions, comma-separated: `https://YOUR-SITE.vercel.app,http://localhost:5173` |

## 6. Deploy the Edge Functions

Install the [Supabase CLI](https://supabase.com/docs/guides/cli), log in, then
from the project folder:

```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase functions deploy create-profile --no-verify-jwt
supabase functions deploy sign-in --no-verify-jwt
supabase functions deploy find-players --no-verify-jwt
supabase functions deploy reset-pin
supabase functions deploy admin-edit-player
supabase functions deploy create-group
supabase functions deploy join-group
supabase functions deploy manage-group
supabase functions deploy recompute-ratings
```

`YOUR_PROJECT_REF` is the `abcd1234` part of your Project URL.

## 7. Put the website on Vercel

1. Push your copy of the code to GitHub.
2. At [vercel.com](https://vercel.com): **Add New → Project**, import the repo.
   Framework: **Vite** (detected).
3. Under **Environment Variables** add (Production and Preview):
   - `VITE_SUPABASE_URL` = your Project URL
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = your publishable key
4. **Deploy.** Your site is at `https://PROJECT-NAME.vercel.app`. Make sure that
   exact address is in `ALLOWED_ORIGINS` (step 5).

`vercel.json` already sends the security headers and makes deep links work.
Every push to `main` redeploys automatically.

## 8. Make yourself admin

1. Open your site, tap **Get started → New player**, and create your profile.
2. In Supabase **SQL Editor**, find your id:

   ```sql
   select id, display_name from public.players order by created_at;
   ```

3. Open `supabase/first-admin.sql`, replace the zeros with your id, and run it.
4. In the app, open **Profile**: an **Admin** button appears. From there you can
   search players, reset a forgotten PIN and fix a name or avatar.

To add another admin later, run the same `insert` with their id.

## 9. Invite your group

Open **Groups → Start a group**, then share the group code. Friends tap
**Get started → New player**, make a profile and join with the code. To play,
tap **New match**: Pickle Roulette puts everyone on courts.

## If the app stops loading data: un-pause Supabase

Free Supabase projects **pause after about a week with no activity**. The site
still opens, and scoring still works offline, but nothing syncs and nobody can
sign in.

To fix it: log in to [supabase.com](https://supabase.com), open the project and
click **Restore project** (or **Resume**). It takes a few minutes; then reload
the app. Nothing is lost. Playing at least once a week keeps it awake.

## Optional: the end-to-end test

See "Run the E2E test" in [README.md](README.md). It needs the service-role key
in a git-ignored `.env.e2e.local` file on your own computer only.
