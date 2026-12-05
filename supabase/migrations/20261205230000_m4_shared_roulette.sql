-- M4: a group's Roulette session lives on the server so every member sees the
-- board and players can move their own court along.
-- Design: docs/superpowers/specs/2026-12-05-m4-shared-roulette-design.md
--
-- - roulette_sessions: one row per session; `state` is the app's JSON
--   ({target, session}); `version` guards against lost updates.
-- - Members read through RLS. No direct writes: the RPCs below check
--   membership, the version and (for non-organizers) that the settings stay.
-- - take_over_scoring: the organizer of the group's active session may also
--   take over any unfinished match in that group.
--
-- ROLLBACK (no real data yet):
--   alter publication supabase_realtime drop table public.roulette_sessions;
--   drop function public.roulette_open(uuid, jsonb), public.roulette_save(uuid, int, jsonb),
--     public.roulette_handover(uuid, uuid), public.roulette_end(uuid);
--   drop table public.roulette_sessions;
--   re-run take_over_scoring from 20261205200000_m3_takeback_realtime.sql.

create table public.roulette_sessions (
  id           uuid primary key default gen_random_uuid(),
  group_id     uuid not null references public.groups (id) on delete cascade,
  organizer_id uuid not null references public.players (id),
  state        jsonb not null,
  version      int not null default 1,
  status       text not null default 'active' check (status in ('active', 'ended')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index roulette_sessions_one_active on public.roulette_sessions (group_id) where status = 'active';
create index roulette_sessions_organizer_idx on public.roulette_sessions (organizer_id);

alter table public.roulette_sessions enable row level security;
revoke all on public.roulette_sessions from anon, authenticated;
grant select on public.roulette_sessions to authenticated;
create policy "roulette_sessions: members read" on public.roulette_sessions for select to authenticated
  using ((select private.is_member_of(group_id)));

-- ---------------------------------------------------------------------------

create function public.roulette_open(p_group uuid, p_state jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  new_id uuid;
begin
  if me is null or not private.is_member_of(p_group) then
    raise exception 'not a member of this group' using errcode = '42501';
  end if;
  -- a second active session for the group fails on the unique index (23505)
  insert into public.roulette_sessions (group_id, organizer_id, state)
  values (p_group, me, p_state)
  returning id into new_id;
  return new_id;
end;
$$;

create function public.roulette_save(p_session uuid, p_version int, p_state jsonb) returns int
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  s public.roulette_sessions;
begin
  select * into s from public.roulette_sessions where id = p_session for update;
  if not found or s.status <> 'active' or me is null or not private.is_member_of(s.group_id) then
    raise exception 'cannot change this session' using errcode = '42501';
  end if;
  if s.version <> p_version then
    raise exception 'session changed, reload' using errcode = '40001';
  end if;
  if me <> s.organizer_id and (
       s.state -> 'target' is distinct from p_state -> 'target'
    or s.state -> 'session' -> 'format' is distinct from p_state -> 'session' -> 'format'
    or s.state -> 'session' -> 'mode' is distinct from p_state -> 'session' -> 'mode'
    or jsonb_array_length(s.state -> 'session' -> 'courts') is distinct from jsonb_array_length(p_state -> 'session' -> 'courts')
  ) then
    raise exception 'only the organizer changes the settings' using errcode = '42501';
  end if;
  update public.roulette_sessions
     set state = p_state, version = s.version + 1, updated_at = now()
   where id = p_session;
  return s.version + 1;
end;
$$;

create function public.roulette_handover(p_session uuid, p_player uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  s public.roulette_sessions;
begin
  select * into s from public.roulette_sessions where id = p_session for update;
  if not found or s.status <> 'active' or me is null or not private.is_member_of(s.group_id) then
    raise exception 'cannot change this session' using errcode = '42501';
  end if;
  -- the organizer hands over; if the organizer has left the group, any member may claim it
  if me <> s.organizer_id and exists (
    select 1 from public.group_members where group_id = s.group_id and player_id = s.organizer_id
  ) then
    raise exception 'only the organizer hands over' using errcode = '42501';
  end if;
  if not exists (select 1 from public.group_members where group_id = s.group_id and player_id = p_player) then
    raise exception 'the new organizer must be in the group' using errcode = '42501';
  end if;
  update public.roulette_sessions
     set organizer_id = p_player, version = s.version + 1, updated_at = now()
   where id = p_session;
end;
$$;

create function public.roulette_end(p_session uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  update public.roulette_sessions
     set status = 'ended', version = version + 1, updated_at = now()
   where id = p_session and status = 'active' and organizer_id = me;
  if not found then
    raise exception 'only the organizer ends the session' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public.roulette_open(uuid, jsonb), public.roulette_save(uuid, int, jsonb),
  public.roulette_handover(uuid, uuid), public.roulette_end(uuid) from public, anon;
grant execute on function public.roulette_open(uuid, jsonb), public.roulette_save(uuid, int, jsonb),
  public.roulette_handover(uuid, uuid), public.roulette_end(uuid) to authenticated;

-- ---------------------------------------------------------------------------

create or replace function public.take_over_scoring(p_match uuid) returns void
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
     and (
       m.created_by = me
       or exists (select 1 from public.match_players mp where mp.match_id = p_match and mp.player_id = me)
       or exists (select 1 from public.roulette_sessions rs
                   where rs.group_id = m.group_id and rs.status = 'active' and rs.organizer_id = me)
     );
  if not found then
    raise exception 'cannot take over this match' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public.take_over_scoring(uuid) from public, anon;
grant execute on function public.take_over_scoring(uuid) to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'roulette_sessions') then
    alter publication supabase_realtime add table public.roulette_sessions;
  end if;
end;
$$;
