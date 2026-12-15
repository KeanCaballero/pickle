-- M10 Part 1: scheduled games and RSVPs.
-- Design: docs/superpowers/specs/2026-12-15-m10-games-design.md
--
-- - games: a host posts a game for a group (time, place, note, optional cap).
-- - game_rsvps: each member's answer (going / maybe / no). The in-list is the
--   first `cap` going answers by going_since, then player_id; the rest wait.
--   It is never stored (private.game_in works it out).
-- - Members read both tables (RLS). Every write goes through the RPCs below,
--   which also queue push events (kind 'game') for push-dispatch:
--   posted, cancelled, in (moved off the waitlist), reminder (pg_cron, 1 hour).
-- - push_subscriptions gets alert_games; push_subscribe gains p_games
--   (default true, so phones on the previous app version still work).
--
-- ROLLBACK:
--   select cron.unschedule('game-reminders');
--   drop function private.game_reminders(), public.game_rsvp(uuid, text), public.game_cancel(uuid),
--     public.game_edit(uuid, timestamptz, text, text, text, int),
--     public.game_post(uuid, timestamptz, text, text, text, int),
--     private.queue_game_event(uuid, text, uuid[], uuid), private.game_in(uuid), private.is_host_of(uuid);
--   alter publication supabase_realtime drop table public.games, public.game_rsvps;
--   drop table public.game_rsvps, public.games;
--   drop function public.push_subscribe(text, text, text, boolean, boolean, boolean, boolean, boolean, boolean);
--   (then re-create the M8 8-argument push_subscribe from 20261208000000_m8_tournaments.sql)
--   delete from public.push_events where kind = 'game';
--   alter table public.push_events drop constraint push_events_kind_check;
--   alter table public.push_events add constraint push_events_kind_check check (kind in ('opened', 'changed', 'tournament', 'reminder'));
--   alter table public.push_subscriptions drop column alert_games;

create table public.games (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.groups (id) on delete cascade,
  host_id    uuid not null references public.players (id),
  starts_at  timestamptz not null,
  tz         text not null check (length(tz) between 1 and 64),
  place      text not null check (length(place) between 1 and 80),
  note       text not null default '' check (length(note) <= 280),
  cap        int check (cap is null or cap between 4 and 64),
  status     text not null default 'upcoming' check (status in ('upcoming', 'cancelled')),
  reminded   boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index games_group_idx on public.games (group_id, starts_at);
create index games_host_idx on public.games (host_id);
create index games_reminder_idx on public.games (starts_at) where status = 'upcoming' and not reminded;

create table public.game_rsvps (
  game_id     uuid not null references public.games (id) on delete cascade,
  player_id   uuid not null references public.players (id) on delete cascade,
  answer      text not null check (answer in ('going', 'maybe', 'no')),
  going_since timestamptz,
  updated_at  timestamptz not null default now(),
  primary key (game_id, player_id)
);
create index game_rsvps_player_idx on public.game_rsvps (player_id);

alter table public.games enable row level security;
alter table public.game_rsvps enable row level security;
revoke all on public.games, public.game_rsvps from anon, authenticated;
grant select on public.games, public.game_rsvps to authenticated;
create policy "games: members read" on public.games for select to authenticated
  using ((select private.is_member_of(group_id)));
create policy "game_rsvps: members read" on public.game_rsvps for select to authenticated
  using (exists (select 1 from public.games g where g.id = game_id and (select private.is_member_of(g.group_id))));

alter publication supabase_realtime add table public.games, public.game_rsvps;

-- ---------------------------------------------------------------------------

create function private.is_host_of(g uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.group_members where group_id = g and player_id = (select auth.uid()) and role = 'host'
  );
$$;
revoke execute on function private.is_host_of(uuid) from public, anon, authenticated;

-- The in-list: first `cap` going answers by going_since, then player_id (limit null = all).
create function private.game_in(p_game uuid) returns uuid[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(s.player_id order by s.going_since, s.player_id), '{}')
    from (select r.player_id, r.going_since from public.game_rsvps r
           where r.game_id = p_game and r.answer = 'going'
           order by r.going_since, r.player_id
           limit (select cap from public.games where id = p_game)) s;
$$;
revoke execute on function private.game_in(uuid) from public, anon, authenticated;

-- Store a game alert for push-dispatch (only when someone has alerts on).
create function private.queue_game_event(p_game uuid, p_event text, p_players uuid[], p_actor uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce(cardinality(p_players), 0) = 0 or not exists (select 1 from public.push_subscriptions) then
    return;
  end if;
  insert into public.push_events (session_id, group_id, kind, old_state, new_state, old_organizer, new_organizer, actor)
  select g.id, g.group_id, 'game', null,
         jsonb_build_object('event', p_event, 'players', to_jsonb(p_players), 'startsAt', g.starts_at,
                            'tz', g.tz, 'place', g.place, 'groupName', gr.name),
         null, g.host_id, p_actor
    from public.games g join public.groups gr on gr.id = g.group_id
   where g.id = p_game;
  perform private.ping_push_dispatch();
end;
$$;
revoke execute on function private.queue_game_event(uuid, text, uuid[], uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------

create function public.game_post(p_group uuid, p_starts_at timestamptz, p_tz text, p_place text, p_note text, p_cap int)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  new_id uuid;
begin
  if me is null or not private.is_host_of(p_group) then
    raise exception 'only hosts can post games' using errcode = '42501';
  end if;
  if p_starts_at <= now() or p_starts_at > now() + interval '1 year' then
    raise exception 'pick a time in the next year' using errcode = '22023';
  end if;
  insert into public.games (group_id, host_id, starts_at, tz, place, note, cap)
  values (p_group, me, p_starts_at, p_tz, trim(p_place), coalesce(trim(p_note), ''), p_cap)
  returning id into new_id;
  perform private.queue_game_event(new_id, 'posted',
    (select array_agg(player_id) from public.group_members where group_id = p_group and player_id <> me), me);
  return new_id;
end;
$$;

create function public.game_edit(p_id uuid, p_starts_at timestamptz, p_tz text, p_place text, p_note text, p_cap int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  g public.games;
  before uuid[];
  after uuid[];
begin
  select * into g from public.games where id = p_id for update;
  if not found or me is null or not private.is_host_of(g.group_id) then
    raise exception 'only hosts can edit games' using errcode = '42501';
  end if;
  if g.status <> 'upcoming' or now() >= g.starts_at + interval '6 hours' then
    raise exception 'this game is over or was cancelled' using errcode = '22023';
  end if;
  if p_starts_at <= now() or p_starts_at > now() + interval '1 year' then
    raise exception 'pick a time in the next year' using errcode = '22023';
  end if;
  before := private.game_in(p_id);
  update public.games
     set starts_at = p_starts_at, tz = p_tz, place = trim(p_place), note = coalesce(trim(p_note), ''), cap = p_cap,
         reminded = case when p_starts_at = g.starts_at then reminded else false end,
         updated_at = now()
   where id = p_id;
  after := private.game_in(p_id);
  perform private.queue_game_event(p_id, 'in',
    (select array_agg(x) from unnest(after) x where x <> all (before) and x <> me), me);
end;
$$;

create function public.game_cancel(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  g public.games;
begin
  select * into g from public.games where id = p_id for update;
  if not found or me is null or not private.is_host_of(g.group_id) then
    raise exception 'only hosts can cancel games' using errcode = '42501';
  end if;
  if g.status <> 'upcoming' or now() >= g.starts_at + interval '6 hours' then
    raise exception 'this game is over or was cancelled' using errcode = '22023';
  end if;
  update public.games set status = 'cancelled', updated_at = now() where id = p_id;
  perform private.queue_game_event(p_id, 'cancelled',
    (select array_agg(player_id) from public.game_rsvps
      where game_id = p_id and answer in ('going', 'maybe') and player_id <> me), me);
end;
$$;

create function public.game_rsvp(p_id uuid, p_answer text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  g public.games;
  before uuid[];
  after uuid[];
begin
  select * into g from public.games where id = p_id for update;
  if not found or me is null or not private.is_member_of(g.group_id) then
    raise exception 'only group members can answer' using errcode = '42501';
  end if;
  if g.status <> 'upcoming' or now() >= g.starts_at + interval '6 hours' then
    raise exception 'this game is over or was cancelled' using errcode = '22023';
  end if;
  if p_answer not in ('going', 'maybe', 'no') then
    raise exception 'unknown answer' using errcode = '22023';
  end if;
  before := private.game_in(p_id);
  insert into public.game_rsvps (game_id, player_id, answer, going_since)
  values (p_id, me, p_answer, case when p_answer = 'going' then clock_timestamp() end)
  on conflict (game_id, player_id) do update
    set answer = excluded.answer,
        going_since = case when excluded.answer <> 'going' then null
                           when public.game_rsvps.answer = 'going' then public.game_rsvps.going_since
                           else clock_timestamp() end,
        updated_at = now();
  after := private.game_in(p_id);
  perform private.queue_game_event(p_id, 'in',
    (select array_agg(x) from unnest(after) x where x <> all (before) and x <> me), me);
end;
$$;

revoke execute on function public.game_post(uuid, timestamptz, text, text, text, int),
  public.game_edit(uuid, timestamptz, text, text, text, int),
  public.game_cancel(uuid), public.game_rsvp(uuid, text) from public, anon;
grant execute on function public.game_post(uuid, timestamptz, text, text, text, int),
  public.game_edit(uuid, timestamptz, text, text, text, int),
  public.game_cancel(uuid), public.game_rsvp(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Alerts

alter table public.push_subscriptions add column alert_games boolean not null default true;
alter table public.push_events drop constraint push_events_kind_check;
alter table public.push_events add constraint push_events_kind_check
  check (kind in ('opened', 'changed', 'tournament', 'reminder', 'game'));

-- Replaces the M8 8-argument version; p_games defaults to true so phones on the
-- previous app version (which send 8 values) still match. The M7 7-argument
-- version stays.
drop function public.push_subscribe(text, text, text, boolean, boolean, boolean, boolean, boolean);
create function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text,
  p_court boolean, p_next boolean, p_session boolean, p_organizer boolean, p_reminder boolean,
  p_games boolean default true) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  insert into public.push_subscriptions (endpoint, player_id, p256dh, auth, alert_court, alert_next, alert_session,
    alert_organizer, alert_reminder, alert_games)
  values (p_endpoint, me, p_p256dh, p_auth, p_court, p_next, p_session, p_organizer, p_reminder, p_games)
  on conflict (endpoint) do update
    set player_id = me, p256dh = excluded.p256dh, auth = excluded.auth,
        alert_court = excluded.alert_court, alert_next = excluded.alert_next,
        alert_session = excluded.alert_session, alert_organizer = excluded.alert_organizer,
        alert_reminder = excluded.alert_reminder, alert_games = excluded.alert_games;
end;
$$;
revoke execute on function public.push_subscribe(text, text, text, boolean, boolean, boolean, boolean, boolean, boolean) from public, anon;
grant execute on function public.push_subscribe(text, text, text, boolean, boolean, boolean, boolean, boolean, boolean) to authenticated;

-- Every 5 minutes: "Starts in 1 hour" to the in-list of games about to start.
create function private.game_reminders() returns void
language plpgsql security definer set search_path = ''
as $$
declare
  gid uuid;
begin
  for gid in
    update public.games set reminded = true
     where status = 'upcoming' and not reminded
       and starts_at <= now() + interval '1 hour' and starts_at > now() - interval '15 minutes'
    returning id
  loop
    perform private.queue_game_event(gid, 'reminder', private.game_in(gid), null);
  end loop;
end;
$$;
revoke execute on function private.game_reminders() from public, anon, authenticated;

select cron.schedule('game-reminders', '*/5 * * * *', 'select private.game_reminders()');
