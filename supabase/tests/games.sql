-- Checks for 20261215000000_m10_games.sql. Run with execute_sql; everything is
-- rolled back. Any failed assert aborts with its message.
-- p1 = host of G1, p3..p7 = members of G1, p2 = only in G2.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000041', 'g1@pickle.invalid'),
  ('00000000-0000-4000-8000-000000000042', 'g2@pickle.invalid'),
  ('00000000-0000-4000-8000-000000000043', 'g3@pickle.invalid'),
  ('00000000-0000-4000-8000-000000000044', 'g4@pickle.invalid'),
  ('00000000-0000-4000-8000-000000000045', 'g5@pickle.invalid'),
  ('00000000-0000-4000-8000-000000000046', 'g6@pickle.invalid'),
  ('00000000-0000-4000-8000-000000000047', 'g7@pickle.invalid');
insert into public.players (id, display_name, avatar) values
  ('00000000-0000-4000-8000-000000000041', 'P1', 'a'),
  ('00000000-0000-4000-8000-000000000042', 'P2', 'b'),
  ('00000000-0000-4000-8000-000000000043', 'P3', 'c'),
  ('00000000-0000-4000-8000-000000000044', 'P4', 'd'),
  ('00000000-0000-4000-8000-000000000045', 'P5', 'e'),
  ('00000000-0000-4000-8000-000000000046', 'P6', 'f'),
  ('00000000-0000-4000-8000-000000000047', 'P7', 'g');
insert into public.groups (id, name, created_by) values
  ('00000000-0000-4000-9000-000000000041', 'GG1', '00000000-0000-4000-8000-000000000041'),
  ('00000000-0000-4000-9000-000000000042', 'GG2', '00000000-0000-4000-8000-000000000042');
insert into public.group_members (group_id, player_id, role) values
  ('00000000-0000-4000-9000-000000000041', '00000000-0000-4000-8000-000000000041', 'host'),
  ('00000000-0000-4000-9000-000000000041', '00000000-0000-4000-8000-000000000043', 'member'),
  ('00000000-0000-4000-9000-000000000041', '00000000-0000-4000-8000-000000000044', 'member'),
  ('00000000-0000-4000-9000-000000000041', '00000000-0000-4000-8000-000000000045', 'member'),
  ('00000000-0000-4000-9000-000000000041', '00000000-0000-4000-8000-000000000046', 'member'),
  ('00000000-0000-4000-9000-000000000041', '00000000-0000-4000-8000-000000000047', 'member'),
  ('00000000-0000-4000-9000-000000000042', '00000000-0000-4000-8000-000000000042', 'host');
-- someone has alerts on, so events are stored
insert into public.push_subscriptions (endpoint, player_id, p256dh, auth)
values ('https://push.invalid/g1', '00000000-0000-4000-8000-000000000041', 'k', 'a');

create temp table t (k text primary key, v text);
grant all on t to authenticated;
-- clear any real pending events from view: only this test's games count
create temp view ev as
  select e.new_state->>'event' as event, e.new_state->'players' as players, e.session_id
    from public.push_events e where e.kind = 'game' and e.session_id in (select v::uuid from t);
grant select on ev to authenticated;
create or replace function pg_temp.answer_as(who text, ans text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', who), true);
  perform public.game_rsvp((select v::uuid from t where k = 'g'), ans);
end $$;

set local role authenticated;

-- a member who isn't a host can't post
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000043","role":"authenticated"}', true);
do $$
declare refused boolean := false;
begin
  begin
    perform public.game_post('00000000-0000-4000-9000-000000000041', now() + interval '2 days', 'Asia/Manila', 'Rizal', '', null);
  exception when insufficient_privilege then refused := true;
  end;
  assert refused, 'members cannot post';
end $$;

-- the host posts; a time in the past is refused
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000041","role":"authenticated"}', true);
do $$
declare refused boolean := false;
begin
  begin
    perform public.game_post('00000000-0000-4000-9000-000000000041', now() - interval '1 hour', 'Asia/Manila', 'Rizal', '', null);
  exception when invalid_parameter_value then refused := true;
  end;
  assert refused, 'past time refused';
end $$;
insert into t values ('g', public.game_post('00000000-0000-4000-9000-000000000041', now() + interval '2 days',
  'Asia/Manila', 'Rizal courts', 'Bring water', 4)::text);

reset role;
do $$ begin
  assert (select count(*) from ev where event = 'posted') = 1, 'one posted event';
  assert (select players from ev where event = 'posted') @> '["00000000-0000-4000-8000-000000000043"]'::jsonb, 'posted goes to members';
  assert not (select players from ev where event = 'posted') @> '["00000000-0000-4000-8000-000000000041"]'::jsonb, 'not to the poster';
  assert jsonb_array_length((select players from ev where event = 'posted')) = 5, 'all five other members';
end $$;
set local role authenticated;

-- p2 (other group) can't read G1's games or answer
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000042","role":"authenticated"}', true);
do $$
declare refused boolean := false;
begin
  assert (select count(*) from public.games where id = (select v::uuid from t where k = 'g')) = 0, 'outsiders read nothing';
  begin
    perform public.game_rsvp((select v::uuid from t where k = 'g'), 'going');
  exception when insufficient_privilege then refused := true;
  end;
  assert refused, 'outsiders cannot answer';
end $$;

-- cap 4: p1, p3, p4, p5 going (in), then p6 going (waitlist)
select pg_temp.answer_as('00000000-0000-4000-8000-000000000041', 'going');
select pg_temp.answer_as('00000000-0000-4000-8000-000000000043', 'going');
select pg_temp.answer_as('00000000-0000-4000-8000-000000000044', 'going');
select pg_temp.answer_as('00000000-0000-4000-8000-000000000045', 'going');
select pg_temp.answer_as('00000000-0000-4000-8000-000000000046', 'going');

reset role;
do $$ begin
  assert not ('00000000-0000-4000-8000-000000000046'::uuid = any (private.game_in((select v::uuid from t where k = 'g')))),
    'the 5th going waits';
  assert cardinality(private.game_in((select v::uuid from t where k = 'g'))) = 4, 'four are in';
  assert (select count(*) from ev where event = 'in') = 0, 'answering yourself in sends no alert';
end $$;
set local role authenticated;

-- p4 changes to maybe: p6 moves in and is told
select pg_temp.answer_as('00000000-0000-4000-8000-000000000044', 'maybe');
reset role;
do $$ begin
  assert (select count(*) from ev where event = 'in') = 1, 'one you-are-in event';
  assert (select players from ev where event = 'in') = '["00000000-0000-4000-8000-000000000046"]'::jsonb, 'p6 is in';
end $$;
set local role authenticated;

-- p4 comes back to going: last in line (waitlist), not their old spot
select pg_temp.answer_as('00000000-0000-4000-8000-000000000044', 'going');
reset role;
do $$ begin
  assert not ('00000000-0000-4000-8000-000000000044'::uuid = any (private.game_in((select v::uuid from t where k = 'g')))),
    'coming back puts you at the end';
end $$;
set local role authenticated;

-- lowering cap sends nothing: raise to 6 (p4 moves in: one event), then lower to 4 (no event)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000041","role":"authenticated"}', true);
select public.game_edit((select v::uuid from t where k = 'g'), now() + interval '2 days', 'Asia/Manila', 'Rizal courts', 'Bring water', 6);
reset role;
do $$ begin
  assert (select count(*) from ev where event = 'in') = 2, 'raising the cap tells p4';
end $$;
set local role authenticated;
select public.game_edit((select v::uuid from t where k = 'g'), now() + interval '2 days', 'Asia/Manila', 'Rizal courts', 'Bring water', 4);
reset role;
do $$ begin
  assert (select count(*) from ev where event = 'in') = 2, 'lowering the cap sends nothing';
end $$;
set local role authenticated;

-- a member can't edit or cancel
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000043","role":"authenticated"}', true);
do $$
declare refused boolean := false;
begin
  begin
    perform public.game_cancel((select v::uuid from t where k = 'g'));
  exception when insufficient_privilege then refused := true;
  end;
  assert refused, 'members cannot cancel';
end $$;

-- reminder: a second game starting in 30 minutes, p3 going
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000041","role":"authenticated"}', true);
insert into t values ('r', public.game_post('00000000-0000-4000-9000-000000000041', now() + interval '30 minutes',
  'Asia/Manila', 'Rizal courts', '', null)::text);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000043","role":"authenticated"}', true);
select public.game_rsvp((select v::uuid from t where k = 'r'), 'going');
reset role;
select private.game_reminders();
select private.game_reminders();
do $$ begin
  assert (select count(*) from ev where event = 'reminder' and session_id = (select v::uuid from t where k = 'r')) = 1,
    'one reminder, sent once';
  assert (select players from ev where event = 'reminder' and session_id = (select v::uuid from t where k = 'r'))
    = '["00000000-0000-4000-8000-000000000043"]'::jsonb, 'reminder goes to the in-list';
end $$;
set local role authenticated;

-- the host cancels: going and maybe are told; answering afterwards is refused
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000041","role":"authenticated"}', true);
select public.game_cancel((select v::uuid from t where k = 'g'));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000047","role":"authenticated"}', true);
do $$
declare refused boolean := false;
begin
  begin
    perform public.game_rsvp((select v::uuid from t where k = 'g'), 'going');
  exception when invalid_parameter_value then refused := true;
  end;
  assert refused, 'no answers on a cancelled game';
end $$;
reset role;
do $$ begin
  assert (select count(*) from ev where event = 'cancelled') = 1, 'one cancelled event';
  assert jsonb_array_length((select players from ev where event = 'cancelled')) = 4, 'going and maybe, not the host';
end $$;

-- the old 8-value alert call still works
set local role authenticated;
select public.push_subscribe(p_endpoint => 'https://push.invalid/g3', p_p256dh => 'k', p_auth => 'a',
  p_court => true, p_next => true, p_session => true, p_organizer => true, p_reminder => true);
reset role;
do $$ begin
  assert (select alert_games from public.push_subscriptions where endpoint = 'https://push.invalid/g3'), 'games defaults on';
end $$;

select 'games.sql: all checks passed' as result;
rollback;
