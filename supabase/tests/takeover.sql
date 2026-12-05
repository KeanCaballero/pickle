-- Checks for 20261205200000_m3_takeback_realtime.sql. Run with execute_sql;
-- everything is rolled back. Any failed assert aborts with its message.
-- p1 = organizer (started the match, not playing), p2 + p3 = on court, p4 = in the group, not on court.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000011', 'k1@pickle.invalid'),
  ('00000000-0000-4000-8000-000000000012', 'k2@pickle.invalid'),
  ('00000000-0000-4000-8000-000000000013', 'k3@pickle.invalid'),
  ('00000000-0000-4000-8000-000000000014', 'k4@pickle.invalid');
insert into public.players (id, display_name, avatar) values
  ('00000000-0000-4000-8000-000000000011', 'K1', 'a'),
  ('00000000-0000-4000-8000-000000000012', 'K2', 'b'),
  ('00000000-0000-4000-8000-000000000013', 'K3', 'c'),
  ('00000000-0000-4000-8000-000000000014', 'K4', 'd');
insert into public.groups (id, name, created_by) values
  ('00000000-0000-4000-9000-000000000011', 'KG', '00000000-0000-4000-8000-000000000011');
insert into public.group_members (group_id, player_id, role) values
  ('00000000-0000-4000-9000-000000000011', '00000000-0000-4000-8000-000000000011', 'host'),
  ('00000000-0000-4000-9000-000000000011', '00000000-0000-4000-8000-000000000012', 'member'),
  ('00000000-0000-4000-9000-000000000011', '00000000-0000-4000-8000-000000000013', 'member'),
  ('00000000-0000-4000-9000-000000000011', '00000000-0000-4000-8000-000000000014', 'member');
insert into public.matches (id, group_id, created_by, scorer_id, format, status, target_points, win_by, created_at, started_at)
values ('00000000-0000-4000-a000-000000000011', '00000000-0000-4000-9000-000000000011',
        '00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000011',
        'singles', 'active', 11, 2, now(), now());
insert into public.match_players (match_id, player_id, team, position) values
  ('00000000-0000-4000-a000-000000000011', '00000000-0000-4000-8000-000000000012', 'A', 0),
  ('00000000-0000-4000-a000-000000000011', '00000000-0000-4000-8000-000000000013', 'B', 0);

set local role authenticated;

-- a player on court takes over
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000012","role":"authenticated"}', true);
select public.take_over_scoring('00000000-0000-4000-a000-000000000011');
do $$ begin
  assert (select scorer_id from public.matches where id = '00000000-0000-4000-a000-000000000011') = '00000000-0000-4000-8000-000000000012',
    'player on court is now the scorer';
end $$;

-- the organizer (creator, not on court) takes it back
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000011","role":"authenticated"}', true);
select public.take_over_scoring('00000000-0000-4000-a000-000000000011');
do $$ begin
  assert (select scorer_id from public.matches where id = '00000000-0000-4000-a000-000000000011') = '00000000-0000-4000-8000-000000000011',
    'organizer took the court back';
end $$;

-- someone in the group but not on court cannot
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000014","role":"authenticated"}', true);
do $$
declare refused boolean := false;
begin
  begin
    perform public.take_over_scoring('00000000-0000-4000-a000-000000000011');
  exception when insufficient_privilege then refused := true;
  end;
  assert refused, 'a bystander cannot take over';
end $$;

-- nobody takes over a finished match, not even the organizer
reset role;
update public.matches set status = 'completed', winner = 'A', score_a = 11, finished_at = now()
 where id = '00000000-0000-4000-a000-000000000011';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000011","role":"authenticated"}', true);
do $$
declare refused boolean := false;
begin
  begin
    perform public.take_over_scoring('00000000-0000-4000-a000-000000000011');
  exception when insufficient_privilege then refused := true;
  end;
  assert refused, 'finished matches stay put';
end $$;

select 'takeover checks passed' as result;
rollback;
