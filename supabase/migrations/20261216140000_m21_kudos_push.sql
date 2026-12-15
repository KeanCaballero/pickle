-- M21D: Web Push alerts for post-game Kudos.
-- Additive and backward-compatible with M10-M20 clients.

alter table public.push_subscriptions
  add column if not exists alert_kudos boolean not null default true;

alter table public.push_events drop constraint if exists push_events_kind_check;
alter table public.push_events add constraint push_events_kind_check
  check (kind in ('opened', 'changed', 'tournament', 'reminder', 'game', 'kudos'));

-- Replaces the M10 9-argument version; p_kudos defaults to true so older clients still match.
drop function if exists public.push_subscribe(text, text, text, boolean, boolean, boolean, boolean, boolean, boolean);
create function public.push_subscribe(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_court boolean,
  p_next boolean,
  p_session boolean,
  p_organizer boolean,
  p_reminder boolean,
  p_games boolean default true,
  p_kudos boolean default true
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  insert into public.push_subscriptions (
    endpoint, player_id, p256dh, auth,
    alert_court, alert_next, alert_session, alert_organizer, alert_reminder, alert_games, alert_kudos
  )
  values (
    p_endpoint, me, p_p256dh, p_auth,
    p_court, p_next, p_session, p_organizer, p_reminder, p_games, p_kudos
  )
  on conflict (endpoint) do update
    set player_id = me,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        alert_court = excluded.alert_court,
        alert_next = excluded.alert_next,
        alert_session = excluded.alert_session,
        alert_organizer = excluded.alert_organizer,
        alert_reminder = excluded.alert_reminder,
        alert_games = excluded.alert_games,
        alert_kudos = excluded.alert_kudos;
end;
$$;

revoke execute on function public.push_subscribe(text, text, text, boolean, boolean, boolean, boolean, boolean, boolean, boolean) from public, anon;
grant execute on function public.push_subscribe(text, text, text, boolean, boolean, boolean, boolean, boolean, boolean, boolean) to authenticated;

-- Queue a push event when a player receives kudos (only if recipient has kudos alerts enabled).
create or replace function private.queue_kudos_push() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_group_id uuid;
begin
  if new.from_id = new.to_id then
    return null;
  end if;
  if not exists (
    select 1 from public.push_subscriptions
    where player_id = new.to_id and alert_kudos = true
  ) then
    return null;
  end if;
  select group_id into v_group_id from public.matches where id = new.match_id;
  insert into public.push_events (session_id, group_id, kind, old_state, new_state, old_organizer, new_organizer, actor)
  values (
    new.match_id,
    coalesce(v_group_id, new.match_id),
    'kudos',
    null,
    jsonb_build_object(
      'matchId', new.match_id,
      'fromId', new.from_id,
      'toId', new.to_id,
      'tagId', new.tag_id
    ),
    null,
    new.from_id,
    new.from_id
  );
  perform net.http_post(
    url := 'https://akigjduhvcqgvqlylcic.supabase.co/functions/v1/push-dispatch',
    body := '{}'::jsonb,
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 10000
  );
  return null;
end;
$$;

revoke execute on function private.queue_kudos_push() from public, anon, authenticated;

drop trigger if exists player_kudos_push on public.player_kudos;
create trigger player_kudos_push
  after insert on public.player_kudos
  for each row execute function private.queue_kudos_push();
