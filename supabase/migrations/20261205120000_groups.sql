-- Groups (Reclub-style): anyone can start a group (host) or join one with a
-- code; a player can be in many. Every match belongs to one group and is
-- readable by every signed-in player; membership controls writing.
-- Overall ratings are stored server-side (written by recompute-ratings).
-- Design: docs/superpowers/specs/2026-12-05-groups-design.md
--
-- Replaces the single hidden group (players.joined_at + JOIN_CODE secret).
--
-- Tables the Edge Functions use with the service role (pin_attempts,
-- join_attempts, rating_runs, and the PIN-lock functions) live in `public`
-- because PostgREST only exposes `public`; they have RLS on, no policies and
-- no grants to anon/authenticated, so only the service role reaches them.
--
-- ROLLBACK (no real data yet): drop the new tables/functions/trigger, drop
-- matches.group_id, re-add players.joined_at and private.is_member() from
-- 20261205010000_group_membership.sql, and point the policies back at it.

-- ---------------------------------------------------------------------------
-- groups, members, codes

create table public.groups (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 30),
  created_by uuid not null references public.players (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index groups_created_by_idx on public.groups (created_by);
create trigger groups_set_updated_at before insert or update on public.groups
  for each row execute function public.set_updated_at();

create table public.group_members (
  group_id  uuid not null references public.groups (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  role      text not null default 'member' check (role in ('host', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, player_id)
);
create index group_members_player_idx on public.group_members (player_id);

-- Kept apart from `groups` so the code never rides along with the group row
-- that every player can read.
create table public.group_codes (
  group_id   uuid primary key references public.groups (id) on delete cascade,
  code       text not null unique check (code ~ '^[A-HJKMNP-Z2-9]{6}$'),
  updated_at timestamptz not null default now()
);

alter table public.matches add column group_id uuid not null references public.groups (id);
create index matches_group_idx on public.matches (group_id);

-- ---------------------------------------------------------------------------
-- overall ratings (written only by the recompute-ratings Edge Function)

create table public.player_ratings (
  player_id  uuid primary key references public.players (id) on delete cascade,
  rating     int not null,
  wins       int not null default 0,
  losses     int not null default 0,
  streak     int not null default 0,
  form       text not null default '' check (form ~ '^[WL]{0,5}$'),
  updated_at timestamptz not null default now()
);

create table public.group_ratings (
  group_id  uuid not null references public.groups (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  rating    int not null,
  wins      int not null default 0,
  losses    int not null default 0,
  primary key (group_id, player_id)
);
create index group_ratings_player_idx on public.group_ratings (player_id);

create table public.match_rating_changes (
  match_id  uuid not null references public.matches (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  delta     int not null,
  primary key (match_id, player_id)
);
create index match_rating_changes_player_idx on public.match_rating_changes (player_id);

-- ---------------------------------------------------------------------------
-- service-role-only bookkeeping

create table public.rating_runs (
  id        int primary key check (id = 1),
  watermark timestamptz
);

create table public.pin_attempts (
  player_id    uuid primary key references public.players (id) on delete cascade,
  failures     int not null default 0,
  locked_until timestamptz
);

create table public.join_attempts (
  player_id uuid not null references public.players (id) on delete cascade,
  at        timestamptz not null default now()
);
create index join_attempts_player_at_idx on public.join_attempts (player_id, at);

-- ---------------------------------------------------------------------------
-- RLS helpers

create function private.has_profile() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.players where id = (select auth.uid()));
$$;

create function private.is_member_of(g uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.group_members where group_id = g and player_id = (select auth.uid())
  );
$$;

revoke execute on function private.has_profile(), private.is_member_of(uuid) from public, anon;
grant execute on function private.has_profile(), private.is_member_of(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security

alter table public.groups               enable row level security;
alter table public.group_members        enable row level security;
alter table public.group_codes          enable row level security;
alter table public.player_ratings       enable row level security;
alter table public.group_ratings        enable row level security;
alter table public.match_rating_changes enable row level security;
alter table public.rating_runs          enable row level security;
alter table public.pin_attempts         enable row level security;
alter table public.join_attempts        enable row level security;

revoke all on public.groups, public.group_members, public.group_codes,
  public.player_ratings, public.group_ratings, public.match_rating_changes,
  public.rating_runs, public.pin_attempts, public.join_attempts
  from anon, authenticated;

grant select on public.groups, public.group_members, public.group_codes,
  public.player_ratings, public.group_ratings, public.match_rating_changes
  to authenticated;

create policy "groups: read" on public.groups for select to authenticated
  using ((select private.has_profile()));
create policy "group_members: read" on public.group_members for select to authenticated
  using ((select private.has_profile()));
create policy "group_codes: members read" on public.group_codes for select to authenticated
  using ((select private.is_member_of(group_id)));
create policy "player_ratings: read" on public.player_ratings for select to authenticated
  using ((select private.has_profile()));
create policy "group_ratings: read" on public.group_ratings for select to authenticated
  using ((select private.has_profile()));
create policy "match_rating_changes: read" on public.match_rating_changes for select to authenticated
  using ((select private.has_profile()));

-- Every match is public to signed-in players; writing needs membership.
alter policy "players: read" on public.players using ((select private.has_profile()));
alter policy "matches: read" on public.matches using ((select private.has_profile()));
alter policy "match_players: read" on public.match_players using ((select private.has_profile()));
alter policy "match_events: read" on public.match_events using ((select private.has_profile()));

grant insert (group_id) on public.matches to authenticated;
alter policy "matches: create as scorer" on public.matches
  with check ((select private.is_member_of(group_id))
              and created_by = (select auth.uid()) and scorer_id = (select auth.uid()));
alter policy "match_players: creator adds roster" on public.match_players
  with check ((select private.has_profile()) and exists (
    select 1 from public.matches m where m.id = match_id and m.created_by = (select auth.uid())));
alter policy "match_events: scorer appends" on public.match_events
  with check (
    (select private.has_profile())
    and user_id = (select auth.uid())
    and exists (select 1 from public.matches m where m.id = match_id and m.scorer_id = (select auth.uid())));

drop function private.is_member();
alter table public.players drop column joined_at;

-- Every rostered player must be in the match's group. A retried upload of a
-- row that already exists passes through so `on conflict do nothing` works
-- even if the player has left the group since.
create function private.check_roster_group() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.match_players
              where match_id = new.match_id and player_id = new.player_id) then
    return new;
  end if;
  if not exists (
    select 1 from public.matches m
      join public.group_members gm on gm.group_id = m.group_id
     where m.id = new.match_id and gm.player_id = new.player_id
  ) then
    raise exception 'player is not in this match''s group' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function private.check_roster_group() from public, anon, authenticated;
create trigger match_players_same_group before insert on public.match_players
  for each row execute function private.check_roster_group();

-- ---------------------------------------------------------------------------
-- Sync and profile reads (security invoker: RLS still applies)

create function public.pull_matches(p_since timestamptz) returns setof public.matches
language sql stable set search_path = ''
as $$
  select m.* from public.matches m
   where (p_since is null or m.updated_at > p_since)
     and (m.group_id in (select gm.group_id from public.group_members gm where gm.player_id = (select auth.uid()))
          or exists (select 1 from public.match_players mp
                      where mp.match_id = m.id and mp.player_id = (select auth.uid())));
$$;

create function public.pull_events(p_since timestamptz, p_from int, p_limit int) returns setof public.match_events
language sql stable set search_path = ''
as $$
  select e.* from public.match_events e
    join public.matches m on m.id = e.match_id
   where (p_since is null or e.inserted_at > p_since)
     and (m.group_id in (select gm.group_id from public.group_members gm where gm.player_id = (select auth.uid()))
          or exists (select 1 from public.match_players mp
                      where mp.match_id = m.id and mp.player_id = (select auth.uid())))
   order by e.inserted_at, e.event_id
  offset greatest(p_from, 0) limit least(greatest(p_limit, 1), 1000);
$$;

create function public.pull_players(p_since timestamptz) returns setof public.players
language sql stable set search_path = ''
as $$
  select p.* from public.players p
   where (p_since is null or p.updated_at > p_since)
     and (p.id = (select auth.uid())
          or p.id in (select gm.player_id from public.group_members gm
                       where gm.group_id in (select g.group_id from public.group_members g
                                              where g.player_id = (select auth.uid())))
          or p.id in (select mp.player_id from public.match_players mp
                       where mp.match_id in (select x.match_id from public.match_players x
                                              where x.player_id = (select auth.uid()))));
$$;

create function public.player_matches(p_player uuid, p_before timestamptz, p_limit int)
returns table (match jsonb, roster jsonb, group_name text, deltas jsonb)
language sql stable set search_path = ''
as $$
  select to_jsonb(m) - 'updated_at',
         (select jsonb_agg(jsonb_build_object(
                   'match_id', mp.match_id, 'player_id', mp.player_id, 'team', mp.team,
                   'position', mp.position, 'display_name', p.display_name, 'avatar', p.avatar)
                   order by mp.team, mp.position)
            from public.match_players mp join public.players p on p.id = mp.player_id
           where mp.match_id = m.id),
         g.name,
         (select jsonb_object_agg(c.player_id, c.delta)
            from public.match_rating_changes c where c.match_id = m.id)
    from public.matches m
    join public.groups g on g.id = m.group_id
   where m.status = 'completed'
     and exists (select 1 from public.match_players mp where mp.match_id = m.id and mp.player_id = p_player)
     and (p_before is null or m.finished_at < p_before)
   order by m.finished_at desc, m.id desc
   limit least(greatest(p_limit, 1), 100);
$$;

revoke execute on function public.pull_matches(timestamptz), public.pull_events(timestamptz, int, int),
  public.pull_players(timestamptz), public.player_matches(uuid, timestamptz, int) from public, anon;
grant execute on function public.pull_matches(timestamptz), public.pull_events(timestamptz, int, int),
  public.pull_players(timestamptz), public.player_matches(uuid, timestamptz, int) to authenticated;

-- ---------------------------------------------------------------------------
-- PIN lock: reserve a try atomically BEFORE checking the PIN, so parallel
-- guesses can't all see failures = 0. 5 tries, then 15 minutes locked.
-- A correct PIN clears the row (clear_pin_attempts).

create function public.reserve_pin_attempt(p_player uuid, p_now timestamptz default now())
returns table (allowed boolean, retry_after_sec int, failures int)
language plpgsql security definer set search_path = ''
as $$
declare
  r public.pin_attempts;
begin
  insert into public.pin_attempts (player_id) values (p_player) on conflict (player_id) do nothing;
  select * into r from public.pin_attempts a where a.player_id = p_player for update;
  if r.locked_until is not null and r.locked_until > p_now then
    return query select false, ceil(extract(epoch from (r.locked_until - p_now)))::int, r.failures;
    return;
  end if;
  if r.locked_until is not null then
    r.failures := 0; -- the lock ran out: start counting again
  end if;
  update public.pin_attempts a
     set failures = r.failures + 1,
         locked_until = case when r.failures + 1 >= 5 then p_now + interval '15 minutes' end
   where a.player_id = p_player
  returning * into r;
  return query select true, 0, r.failures;
end;
$$;

create function public.clear_pin_attempts(p_player uuid) returns void
language sql security definer set search_path = ''
as $$
  delete from public.pin_attempts where player_id = p_player;
$$;

revoke execute on function public.reserve_pin_attempt(uuid, timestamptz), public.clear_pin_attempts(uuid)
  from public, anon, authenticated;
grant execute on function public.reserve_pin_attempt(uuid, timestamptz), public.clear_pin_attempts(uuid)
  to service_role;
