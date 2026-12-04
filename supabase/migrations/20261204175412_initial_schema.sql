-- PICKLE initial schema: players, matches, rosters, append-only match events.
--
-- Forward-only. Implements the Transport contract in src/sync/transport.ts and
-- the rules tests/unit/fakeServer.ts enforces in the test suite.
--
-- ROLLBACK (only safe before real data exists — this drops everything):
--   drop function if exists public.take_over_scoring(uuid);
--   drop function if exists public.is_admin();  -- (moved to private.* by 20261204175458)
--   drop function if exists public.is_member();
--   drop table if exists public.match_events, public.match_players,
--     public.matches, public.app_admins, public.players cascade;
--   drop function if exists public.set_updated_at();
-- After real data exists, roll back with a new forward migration instead.

-- ---------------------------------------------------------------------------
-- helpers

create function public.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- players: one row per auth user (auth uid = player id). Created only by the
-- create-profile Edge Function (service role). PINs live in Supabase Auth as
-- the password; nothing PIN-related is stored here.

create table public.players (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 20),
  avatar       text not null check (char_length(avatar) between 1 and 8),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index players_updated_at_idx on public.players (updated_at);
create trigger players_set_updated_at before insert or update on public.players
  for each row execute function public.set_updated_at();

-- Group admins (can reset PINs). Granted by hand: see SETUP.md.
create table public.app_admins (
  player_id  uuid primary key references public.players (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- A session alone is not membership: Supabase sign-ups / anonymous sign-ins
-- also get the `authenticated` role. Members are users with a players row,
-- which only create-profile (join code) can create.
create function public.is_member() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.players where id = (select auth.uid()));
$$;

create function public.is_admin() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.app_admins where player_id = (select auth.uid()));
$$;

-- ---------------------------------------------------------------------------
-- matches: the summary row. Events are the source of truth; the summary is
-- what lists and rankings read. `number` is assigned by the server (G-011).
-- `updated_at` (server clock) is the download cursor — never client time.

create table public.matches (
  id            uuid primary key,
  number        bigint generated always as identity unique,
  created_by    uuid not null references public.players (id),
  scorer_id     uuid not null references public.players (id),
  format        text not null check (format in ('singles', 'doubles')),
  status        text not null check (status in ('active', 'paused', 'completed')),
  target_points int  not null check (target_points between 1 and 99),
  win_by        int  not null check (win_by between 1 and 10),
  score_a       int  not null default 0 check (score_a between 0 and 99),
  score_b       int  not null default 0 check (score_b between 0 and 99),
  winner        text check (winner in ('A', 'B')),
  location      text check (char_length(location) <= 80),
  notes         text check (char_length(notes) <= 2000),
  created_at    timestamptz not null,
  started_at    timestamptz not null,
  finished_at   timestamptz,
  updated_at    timestamptz not null default now(),
  check ((status = 'completed') = (winner is not null and finished_at is not null))
);
create index matches_updated_at_idx on public.matches (updated_at);
create index matches_scorer_idx on public.matches (scorer_id);
create trigger matches_set_updated_at before insert or update on public.matches
  for each row execute function public.set_updated_at();

create table public.match_players (
  match_id  uuid not null references public.matches (id) on delete cascade,
  player_id uuid not null references public.players (id),
  team      text not null check (team in ('A', 'B')),
  position  smallint not null check (position in (0, 1)),
  primary key (match_id, player_id),
  unique (match_id, team, position)
);
create index match_players_player_idx on public.match_players (player_id);

-- Append-only. `inserted_at` (server clock) is the download cursor.
-- unique (match_id, seq) is what makes a stale second scorer's events REJECTED.
create table public.match_events (
  event_id    uuid primary key,
  match_id    uuid not null references public.matches (id) on delete cascade,
  device_id   text not null check (char_length(device_id) <= 64),
  user_id     uuid not null references public.players (id),
  seq         int  not null check (seq >= 1),
  type        text not null check (type in (
                'MATCH_STARTED', 'RALLY_WON', 'MATCH_PAUSED', 'MATCH_RESUMED',
                'UNDO', 'SCORE_CORRECTED', 'NOTE_ADDED', 'MATCH_FINISHED')),
  data        jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 4096),
  created_at  timestamptz not null,
  inserted_at timestamptz not null default now(),
  unique (match_id, seq)
);
create index match_events_inserted_at_idx on public.match_events (inserted_at);

-- ---------------------------------------------------------------------------
-- Row Level Security. Nothing is readable or writable without a session AND
-- a players row (is_member). Also turn off public sign-ups and anonymous
-- sign-ins in Auth settings (SETUP.md) as a second layer.

alter table public.players       enable row level security;
alter table public.app_admins    enable row level security;
alter table public.matches       enable row level security;
alter table public.match_players enable row level security;
alter table public.match_events  enable row level security;

revoke all on public.players, public.app_admins, public.matches,
  public.match_players, public.match_events from anon, authenticated;

grant select on public.players, public.matches, public.match_players, public.match_events to authenticated;
grant select on public.app_admins to authenticated;

-- players: everyone in the group can see everyone; you can edit only your
-- own name and avatar. Inserts come from the create-profile function only.
grant update (display_name, avatar) on public.players to authenticated;
create policy "players: read" on public.players for select to authenticated
  using (id = (select auth.uid()) or (select public.is_member()));
create policy "players: edit own profile" on public.players for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "app_admins: see yourself" on public.app_admins for select to authenticated
  using (player_id = (select auth.uid()));

-- matches: you create matches you score; only the scorer updates the
-- summary columns, and only until the match is completed.
grant insert (id, created_by, scorer_id, format, status, target_points, win_by,
              score_a, score_b, winner, location, notes, created_at, started_at, finished_at)
  on public.matches to authenticated;
grant update (status, score_a, score_b, winner, notes, finished_at) on public.matches to authenticated;
create policy "matches: read" on public.matches for select to authenticated using ((select public.is_member()));
create policy "matches: create as scorer" on public.matches for insert to authenticated
  with check ((select public.is_member()) and created_by = (select auth.uid()) and scorer_id = (select auth.uid()));
create policy "matches: scorer updates until completed" on public.matches for update to authenticated
  using (scorer_id = (select auth.uid()) and status <> 'completed')
  with check (scorer_id = (select auth.uid()));

-- rosters: written once by the match creator.
grant insert on public.match_players to authenticated;
create policy "match_players: read" on public.match_players for select to authenticated using ((select public.is_member()));
create policy "match_players: creator adds roster" on public.match_players for insert to authenticated
  with check ((select public.is_member()) and exists (
    select 1 from public.matches m where m.id = match_id and m.created_by = (select auth.uid())));

-- events: only the current scorer appends, as themselves. Never updated or deleted.
grant insert (event_id, match_id, device_id, user_id, seq, type, data, created_at)
  on public.match_events to authenticated;
create policy "match_events: read" on public.match_events for select to authenticated using ((select public.is_member()));
create policy "match_events: scorer appends" on public.match_events for insert to authenticated
  with check (
    (select public.is_member())
    and user_id = (select auth.uid())
    and exists (select 1 from public.matches m where m.id = match_id and m.scorer_id = (select auth.uid())));

-- ---------------------------------------------------------------------------
-- Hand scoring to another player on the roster (e.g. the scorer's phone died).
-- Their device then continues from the server's latest seq; anything the old
-- scorer uploads afterwards clashes on (match_id, seq) and is REJECTED.

create function public.take_over_scoring(p_match uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  update public.matches m
     set scorer_id = me
   where m.id = p_match
     and m.status <> 'completed'
     and exists (select 1 from public.match_players mp where mp.match_id = p_match and mp.player_id = me);
  if not found then
    raise exception 'cannot take over this match' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public.take_over_scoring(uuid) from public, anon;
grant execute on function public.take_over_scoring(uuid) to authenticated;
revoke execute on function public.is_member() from public, anon;
grant execute on function public.is_member() to authenticated;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
