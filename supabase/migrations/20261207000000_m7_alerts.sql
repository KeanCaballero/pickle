-- M7: turn alerts (Web Push).
-- Design: docs/superpowers/specs/2026-12-05-m7-alerts-design.md
--
-- - push_subscriptions: one row per device that turned alerts on, with its
--   per-type choices. Written only through push_subscribe / push_unsubscribe.
-- - push_events: each Roulette board change, stored by a trigger (only while
--   someone has alerts on) for the push-dispatch Edge Function, which the
--   trigger pings through pg_net. The function claims events with
--   push_claim_events() and works out who to alert.
-- - push_next_sent: who was already told "You're up next" in a session.
-- Players never read these tables; only the service role (the function) does.
--
-- ROLLBACK:
--   drop trigger roulette_sessions_push on public.roulette_sessions;
--   drop function private.queue_push_event(), public.push_claim_events(),
--     public.push_subscribe(text, text, text, boolean, boolean, boolean, boolean), public.push_unsubscribe(text);
--   drop table public.push_next_sent, public.push_events, public.push_subscriptions;

create extension if not exists pg_net with schema extensions;

create table public.push_subscriptions (
  endpoint        text primary key check (endpoint like 'https://%' and length(endpoint) <= 1000),
  player_id       uuid not null references public.players (id) on delete cascade,
  p256dh          text not null check (length(p256dh) <= 200),
  auth            text not null check (length(auth) <= 100),
  alert_court     boolean not null default true,
  alert_next      boolean not null default true,
  alert_session   boolean not null default true,
  alert_organizer boolean not null default true,
  created_at      timestamptz not null default now()
);
create index push_subscriptions_player_idx on public.push_subscriptions (player_id);

create table public.push_events (
  id            bigint generated always as identity primary key,
  session_id    uuid not null,
  group_id      uuid not null,
  kind          text not null check (kind in ('opened', 'changed')),
  old_state     jsonb,
  new_state     jsonb not null,
  old_organizer uuid,
  new_organizer uuid not null,
  actor         uuid,
  created_at    timestamptz not null default now(),
  claimed_at    timestamptz
);
create index push_events_pending_idx on public.push_events (id) where claimed_at is null;

create table public.push_next_sent (
  session_id uuid not null references public.roulette_sessions (id) on delete cascade,
  player_id  uuid not null,
  primary key (session_id, player_id)
);

alter table public.push_subscriptions enable row level security;
alter table public.push_events enable row level security;
alter table public.push_next_sent enable row level security;
revoke all on public.push_subscriptions, public.push_events, public.push_next_sent from anon, authenticated;

-- ---------------------------------------------------------------------------

-- Turn alerts on for this device (or change its choices). A device that was
-- signed in as someone else moves to the caller.
create function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text,
  p_court boolean, p_next boolean, p_session boolean, p_organizer boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  insert into public.push_subscriptions (endpoint, player_id, p256dh, auth, alert_court, alert_next, alert_session, alert_organizer)
  values (p_endpoint, me, p_p256dh, p_auth, p_court, p_next, p_session, p_organizer)
  on conflict (endpoint) do update
    set player_id = me, p256dh = excluded.p256dh, auth = excluded.auth,
        alert_court = excluded.alert_court, alert_next = excluded.alert_next,
        alert_session = excluded.alert_session, alert_organizer = excluded.alert_organizer;
end;
$$;

create function public.push_unsubscribe(p_endpoint text) returns void
language sql security definer set search_path = ''
as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and player_id = (select auth.uid());
$$;

revoke execute on function public.push_subscribe(text, text, text, boolean, boolean, boolean, boolean), public.push_unsubscribe(text) from public, anon;
grant execute on function public.push_subscribe(text, text, text, boolean, boolean, boolean, boolean), public.push_unsubscribe(text) to authenticated;

-- The function's claim: pending events in order, each handed out once.
-- Events older than 10 minutes are dropped (an alert that late is wrong), and
-- claimed events are kept a day.
create function public.push_claim_events() returns setof public.push_events
language plpgsql set search_path = ''
as $$
begin
  delete from public.push_events where created_at < now() - interval '1 day';
  update public.push_events set claimed_at = now()
   where claimed_at is null and created_at < now() - interval '10 minutes';
  return query
    update public.push_events e set claimed_at = now()
     where e.id in (select id from public.push_events where claimed_at is null order by id limit 100 for update skip locked)
    returning e.*;
end;
$$;
revoke execute on function public.push_claim_events() from public, anon, authenticated;
grant execute on function public.push_claim_events() to service_role;

-- ---------------------------------------------------------------------------

create function private.queue_push_event() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status <> 'active' then
    delete from public.push_next_sent where session_id = new.id;
    return null;
  end if;
  if tg_op = 'UPDATE' and old.state = new.state and old.organizer_id = new.organizer_id then
    return null;
  end if;
  if not exists (select 1 from public.push_subscriptions) then
    return null;
  end if;
  insert into public.push_events (session_id, group_id, kind, old_state, new_state, old_organizer, new_organizer, actor)
  values (new.id, new.group_id,
          case when tg_op = 'INSERT' then 'opened' else 'changed' end,
          case when tg_op = 'UPDATE' then old.state end,
          new.state,
          case when tg_op = 'UPDATE' then old.organizer_id end,
          new.organizer_id,
          (select auth.uid()));
  -- Sent after commit; the function only drains events already stored here.
  perform net.http_post(
    url := 'https://akigjduhvcqgvqlylcic.supabase.co/functions/v1/push-dispatch',
    body := '{}'::jsonb,
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 10000
  );
  return null;
end;
$$;
revoke execute on function private.queue_push_event() from public, anon, authenticated;

create trigger roulette_sessions_push
  after insert or update on public.roulette_sessions
  for each row execute function private.queue_push_event();
