-- M8: tournaments.
-- Design: docs/superpowers/specs/2026-12-05-m8-tournaments-design.md
--
-- - tournaments: one row per tournament; `state` is the app's JSON
--   (domain/tournament.ts), `version` guards against lost updates.
-- - Members read through RLS. Members join and leave through RPCs that only
--   touch their own entry, during sign-up. Everything else is the organizer's.
-- - Alerts: calling a game to a court sends "Head to Court" (push_events kind
--   'tournament'); a pg_cron job every 5 minutes sends "Starts in 30 minutes"
--   (kind 'reminder'), new checkbox alert_reminder.
--
-- ROLLBACK:
--   select cron.unschedule('tournament-reminders');
--   alter publication supabase_realtime drop table public.tournaments;
--   drop trigger tournaments_push on public.tournaments;
--   drop function private.queue_tournament_event(), private.tournament_reminders(),
--     public.tournament_create(uuid, jsonb), public.tournament_save(uuid, int, jsonb, text, uuid[]),
--     public.tournament_join(uuid, uuid), public.tournament_leave(uuid), public.tournament_handover(uuid, uuid),
--     public.push_subscribe(text, text, text, boolean, boolean, boolean, boolean, boolean);
--   drop table public.tournaments;
--   alter table public.push_subscriptions drop column alert_reminder;
--   re-add the push_events kind check from 20261207000000_m7_alerts.sql.

create extension if not exists pg_cron;

create table public.tournaments (
  id               uuid primary key default gen_random_uuid(),
  group_id         uuid not null references public.groups (id) on delete cascade,
  organizer_id     uuid not null references public.players (id),
  state            jsonb not null,
  version          int not null default 1,
  status           text not null default 'upcoming' check (status in ('upcoming', 'live', 'done', 'cancelled')),
  starts_at        timestamptz not null,
  reminded         boolean not null default false,
  champion_players uuid[] not null default '{}',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (pg_column_size(state) < 200000)
);
create index tournaments_group_idx on public.tournaments (group_id);
create index tournaments_organizer_idx on public.tournaments (organizer_id);
create index tournaments_reminder_idx on public.tournaments (starts_at) where status = 'upcoming' and not reminded;

alter table public.tournaments enable row level security;
revoke all on public.tournaments from anon, authenticated;
grant select on public.tournaments to authenticated;
create policy "tournaments: members read" on public.tournaments for select to authenticated
  using ((select private.is_member_of(group_id)));

-- ---------------------------------------------------------------------------

create function public.tournament_create(p_group uuid, p_state jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  new_id uuid;
begin
  if me is null or not private.is_member_of(p_group) then
    raise exception 'not a member of this group' using errcode = '42501';
  end if;
  if p_state ->> 'phase' is distinct from 'signup' or length(coalesce(p_state ->> 'name', '')) not between 1 and 40 then
    raise exception 'bad tournament' using errcode = '22023';
  end if;
  insert into public.tournaments (group_id, organizer_id, state, starts_at)
  values (p_group, me, p_state, (p_state ->> 'startsAt')::timestamptz)
  returning id into new_id;
  return new_id;
end;
$$;

-- The organizer's save: any change, checked against the version.
create function public.tournament_save(p_id uuid, p_version int, p_state jsonb, p_status text, p_champions uuid[]) returns int
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  t public.tournaments;
begin
  select * into t from public.tournaments where id = p_id for update;
  if not found or me is null or t.organizer_id <> me or t.status in ('done', 'cancelled') then
    raise exception 'only the organizer changes this tournament' using errcode = '42501';
  end if;
  if t.version <> p_version then
    raise exception 'tournament changed, reload' using errcode = '40001';
  end if;
  if p_status not in ('upcoming', 'live', 'done', 'cancelled') or (t.status = 'live' and p_status = 'upcoming') then
    raise exception 'bad status' using errcode = '22023';
  end if;
  update public.tournaments
     set state = p_state, status = p_status, version = t.version + 1, updated_at = now(),
         starts_at = (p_state ->> 'startsAt')::timestamptz,
         reminded = case when (p_state ->> 'startsAt')::timestamptz <> t.starts_at then false else t.reminded end,
         champion_players = case when p_status = 'done' then coalesce(p_champions, '{}') else '{}' end
   where id = p_id;
  return t.version + 1;
end;
$$;

-- Sign up (sign-up phase only): as a pair with a group member, alone (doubles:
-- waits for Auto-pair), or for singles as yourself.
create function public.tournament_join(p_id uuid, p_partner uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  t public.tournaments;
  everyone text[];
  doubles boolean;
  pair text[];
begin
  select * into t from public.tournaments where id = p_id for update;
  if not found or me is null or not private.is_member_of(t.group_id) or t.status <> 'upcoming' or t.state ->> 'phase' <> 'signup' then
    raise exception 'sign-up is closed' using errcode = '42501';
  end if;
  select coalesce(array_agg(p), '{}') into everyone from (
    select jsonb_array_elements_text(tm -> 'players') p from jsonb_array_elements(t.state -> 'teams') tm
    union all select jsonb_array_elements_text(t.state -> 'solo')
  ) x;
  if jsonb_array_length(t.state -> 'teams') >= 32 then
    raise exception 'the tournament is full' using errcode = '22023';
  end if;
  if me::text = any (everyone) or (p_partner is not null and p_partner::text = any (everyone)) then
    raise exception 'already signed up' using errcode = '23505';
  end if;
  doubles := t.state ->> 'matchFormat' = 'doubles';
  if p_partner is not null then
    if not doubles or p_partner = me or not exists (
      select 1 from public.group_members where group_id = t.group_id and player_id = p_partner) then
      raise exception 'bad partner' using errcode = '22023';
    end if;
    pair := array(select x from unnest(array[me::text, p_partner::text]) x order by x collate "C");
    t.state := jsonb_set(t.state, '{teams}', (t.state -> 'teams') || jsonb_build_object('id', array_to_string(pair, '+'), 'players', to_jsonb(pair)));
  elsif doubles then
    t.state := jsonb_set(t.state, '{solo}', (t.state -> 'solo') || to_jsonb(me::text));
  else
    t.state := jsonb_set(t.state, '{teams}', (t.state -> 'teams') || jsonb_build_object('id', me::text, 'players', jsonb_build_array(me::text)));
  end if;
  update public.tournaments set state = t.state, version = t.version + 1, updated_at = now() where id = p_id;
end;
$$;

-- Leave during sign-up: takes out your team (a pair leaves together) or your solo entry.
create function public.tournament_leave(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  t public.tournaments;
begin
  select * into t from public.tournaments where id = p_id for update;
  if not found or me is null or t.status <> 'upcoming' or t.state ->> 'phase' <> 'signup' then
    raise exception 'sign-up is closed' using errcode = '42501';
  end if;
  t.state := jsonb_set(t.state, '{teams}', coalesce((
    select jsonb_agg(tm) from jsonb_array_elements(t.state -> 'teams') tm where not (tm -> 'players' ? me::text)
  ), '[]'::jsonb));
  t.state := jsonb_set(t.state, '{solo}', coalesce((
    select jsonb_agg(p) from jsonb_array_elements(t.state -> 'solo') p where p #>> '{}' <> me::text
  ), '[]'::jsonb));
  update public.tournaments set state = t.state, version = t.version + 1, updated_at = now() where id = p_id;
end;
$$;

create function public.tournament_handover(p_id uuid, p_player uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  t public.tournaments;
begin
  select * into t from public.tournaments where id = p_id for update;
  if not found or me is null or not private.is_member_of(t.group_id) or t.status in ('done', 'cancelled') then
    raise exception 'cannot change this tournament' using errcode = '42501';
  end if;
  -- the organizer hands over; if the organizer has left the group, any member may claim it
  if me <> t.organizer_id and exists (
    select 1 from public.group_members where group_id = t.group_id and player_id = t.organizer_id
  ) then
    raise exception 'only the organizer hands over' using errcode = '42501';
  end if;
  if not exists (select 1 from public.group_members where group_id = t.group_id and player_id = p_player) then
    raise exception 'the new organizer must be in the group' using errcode = '42501';
  end if;
  update public.tournaments set organizer_id = p_player, version = t.version + 1, updated_at = now() where id = p_id;
end;
$$;

revoke execute on function public.tournament_create(uuid, jsonb), public.tournament_save(uuid, int, jsonb, text, uuid[]),
  public.tournament_join(uuid, uuid), public.tournament_leave(uuid), public.tournament_handover(uuid, uuid) from public, anon;
grant execute on function public.tournament_create(uuid, jsonb), public.tournament_save(uuid, int, jsonb, text, uuid[]),
  public.tournament_join(uuid, uuid), public.tournament_leave(uuid), public.tournament_handover(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Alerts

alter table public.push_subscriptions add column alert_reminder boolean not null default true;
alter table public.push_events drop constraint push_events_kind_check;
alter table public.push_events add constraint push_events_kind_check check (kind in ('opened', 'changed', 'tournament', 'reminder'));

-- The M7 7-argument version stays for phones still on the previous app version.
create function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text,
  p_court boolean, p_next boolean, p_session boolean, p_organizer boolean, p_reminder boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  insert into public.push_subscriptions (endpoint, player_id, p256dh, auth, alert_court, alert_next, alert_session, alert_organizer, alert_reminder)
  values (p_endpoint, me, p_p256dh, p_auth, p_court, p_next, p_session, p_organizer, p_reminder)
  on conflict (endpoint) do update
    set player_id = me, p256dh = excluded.p256dh, auth = excluded.auth,
        alert_court = excluded.alert_court, alert_next = excluded.alert_next,
        alert_session = excluded.alert_session, alert_organizer = excluded.alert_organizer,
        alert_reminder = excluded.alert_reminder;
end;
$$;
revoke execute on function public.push_subscribe(text, text, text, boolean, boolean, boolean, boolean, boolean) from public, anon;
grant execute on function public.push_subscribe(text, text, text, boolean, boolean, boolean, boolean, boolean) to authenticated;

create function private.ping_push_dispatch() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform net.http_post(
    url := 'https://akigjduhvcqgvqlylcic.supabase.co/functions/v1/push-dispatch',
    body := '{}'::jsonb,
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 10000
  );
end;
$$;
revoke execute on function private.ping_push_dispatch() from public, anon, authenticated;

-- A game called to a court (or a handover): store the change for push-dispatch.
create function private.queue_tournament_event() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status <> 'live' then
    return null;
  end if;
  if old.state -> 'called' = new.state -> 'called' and old.organizer_id = new.organizer_id then
    return null;
  end if;
  if not exists (select 1 from public.push_subscriptions) then
    return null;
  end if;
  insert into public.push_events (session_id, group_id, kind, old_state, new_state, old_organizer, new_organizer, actor)
  values (new.id, new.group_id, 'tournament', old.state, new.state, old.organizer_id, new.organizer_id, (select auth.uid()));
  perform private.ping_push_dispatch();
  return null;
end;
$$;
revoke execute on function private.queue_tournament_event() from public, anon, authenticated;

create trigger tournaments_push
  after update on public.tournaments
  for each row execute function private.queue_tournament_event();

-- Every 5 minutes: "Starts in 30 minutes" for tournaments about to start.
create function private.tournament_reminders() returns void
language plpgsql security definer set search_path = ''
as $$
declare
  n int;
begin
  with due as (
    update public.tournaments set reminded = true
     where status = 'upcoming' and not reminded
       and starts_at <= now() + interval '30 minutes' and starts_at > now() - interval '15 minutes'
    returning *
  )
  insert into public.push_events (session_id, group_id, kind, old_state, new_state, old_organizer, new_organizer, actor)
  select id, group_id, 'reminder', null, state, null, organizer_id, null
    from due where exists (select 1 from public.push_subscriptions);
  get diagnostics n = row_count;
  if n > 0 then
    perform private.ping_push_dispatch();
  end if;
end;
$$;
revoke execute on function private.tournament_reminders() from public, anon, authenticated;

select cron.schedule('tournament-reminders', '*/5 * * * *', 'select private.tournament_reminders()');

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tournaments') then
    alter publication supabase_realtime add table public.tournaments;
  end if;
end;
$$;
