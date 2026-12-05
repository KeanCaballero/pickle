-- Checks for 20261205120000_groups.sql. Run with execute_sql; everything is
-- rolled back. Any failed assert aborts with its message.
begin;

-- seed (as the migration owner): p1 in g1, p2 in g2, p3 in g1
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 't1@pickle.invalid'),
  ('00000000-0000-4000-8000-000000000002', 't2@pickle.invalid'),
  ('00000000-0000-4000-8000-000000000003', 't3@pickle.invalid');
insert into public.players (id, display_name, avatar) values
  ('00000000-0000-4000-8000-000000000001', 'T1', 'a'),
  ('00000000-0000-4000-8000-000000000002', 'T2', 'b'),
  ('00000000-0000-4000-8000-000000000003', 'T3', 'c');
insert into public.groups (id, name, created_by) values
  ('00000000-0000-4000-9000-000000000001', 'G1', '00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-9000-000000000002', 'G2', '00000000-0000-4000-8000-000000000002');
insert into public.group_members (group_id, player_id, role) values
  ('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-8000-000000000001', 'host'),
  ('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-8000-000000000003', 'member'),
  ('00000000-0000-4000-9000-000000000002', '00000000-0000-4000-8000-000000000002', 'host');
insert into public.group_codes (group_id, code) values
  ('00000000-0000-4000-9000-000000000001', 'ABC234'),
  ('00000000-0000-4000-9000-000000000002', 'XYZ789');
-- a G2 match by p2 (p1 not involved)
insert into public.matches (id, group_id, created_by, scorer_id, format, status, target_points, win_by, created_at, started_at)
values ('00000000-0000-4000-a000-000000000002', '00000000-0000-4000-9000-000000000002',
        '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002',
        'singles', 'active', 11, 2, now(), now());

-- PIN lock (service-role function, called here as owner)
do $$
declare r record; i int;
begin
  for i in 1..5 loop
    select * into r from public.reserve_pin_attempt('00000000-0000-4000-8000-000000000001', '2026-12-05T10:00:00Z');
    assert r.allowed, 'try ' || i || ' should be allowed';
  end loop;
  assert r.failures = 5, 'five failures counted';
  select * into r from public.reserve_pin_attempt('00000000-0000-4000-8000-000000000001', '2026-12-05T10:00:00Z');
  assert not r.allowed and r.retry_after_sec = 900, 'sixth try locked for 900s, got ' || r.retry_after_sec;
  select * into r from public.reserve_pin_attempt('00000000-0000-4000-8000-000000000001', '2026-12-05T10:15:01Z');
  assert r.allowed and r.failures = 1, 'lock expired: counting restarts';
  perform public.clear_pin_attempts('00000000-0000-4000-8000-000000000001');
  assert not exists (select 1 from public.pin_attempts where player_id = '00000000-0000-4000-8000-000000000001'), 'cleared';
end $$;

-- now act as p1
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

do $$
declare n int;
begin
  -- public reads
  select count(*) into n from public.matches where id = '00000000-0000-4000-a000-000000000002';
  assert n = 1, 'p1 can read a G2 match (every match is public)';
  select count(*) into n from public.groups;
  assert n = 2, 'p1 sees both groups';
  -- codes: own group only
  select count(*) into n from public.group_codes where group_id = '00000000-0000-4000-9000-000000000001';
  assert n = 1, 'p1 reads own group code';
  select count(*) into n from public.group_codes where group_id = '00000000-0000-4000-9000-000000000002';
  assert n = 0, 'p1 cannot read G2 code';
  -- sync filter: G2 match is not in p1's pull
  select count(*) into n from public.pull_matches(null) where id = '00000000-0000-4000-a000-000000000002';
  assert n = 0, 'pull_matches excludes other groups';
  -- bookkeeping tables are invisible
  begin
    perform 1 from public.pin_attempts;
    assert false, 'pin_attempts must not be readable';
  exception when insufficient_privilege then null;
  end;
end $$;

-- p1 cannot create a match in G2
do $$
begin
  insert into public.matches (id, group_id, created_by, scorer_id, format, status, target_points, win_by, created_at, started_at)
  values ('00000000-0000-4000-a000-000000000099', '00000000-0000-4000-9000-000000000002',
          '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001',
          'singles', 'active', 11, 2, now(), now());
  assert false, 'insert into G2 should be refused';
exception when insufficient_privilege then null;
end $$;

-- positive: p1 creates a match in G1, rosters members, appends an event
insert into public.matches (id, group_id, created_by, scorer_id, format, status, target_points, win_by, created_at, started_at)
values ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-9000-000000000001',
        '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001',
        'singles', 'active', 11, 2, now(), now());
insert into public.match_players (match_id, player_id, team, position) values
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-8000-000000000001', 'A', 0),
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-8000-000000000003', 'B', 0);
insert into public.match_events (event_id, match_id, device_id, user_id, seq, type, data, created_at)
values ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-000000000001', 'dev',
        '00000000-0000-4000-8000-000000000001', 1, 'MATCH_STARTED', '{}', now());

do $$
declare n int;
begin
  select count(*) into n from public.pull_matches(null) where id = '00000000-0000-4000-a000-000000000001';
  assert n = 1, 'pull_matches includes own group match';
  select count(*) into n from public.pull_events(null, 0, 100);
  assert n = 1, 'pull_events returns own group events';
  select count(*) into n from public.pull_players(null);
  assert n = 2, 'pull_players: me + group mate (not p2), got ' || n;
end $$;

-- roster: a non-member (p2) is refused
do $$
begin
  insert into public.match_players (match_id, player_id, team, position)
  values ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-8000-000000000002', 'B', 1);
  assert false, 'non-member roster should be refused';
exception when insufficient_privilege then null;
end $$;

-- re-uploading an existing roster row still works after the player left
reset role;
delete from public.group_members
 where group_id = '00000000-0000-4000-9000-000000000001' and player_id = '00000000-0000-4000-8000-000000000003';
set local role authenticated;
insert into public.match_players (match_id, player_id, team, position)
values ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-8000-000000000003', 'B', 0)
on conflict do nothing;

-- anon sees nothing
reset role;
set local role anon;
do $$
begin
  perform 1 from public.matches;
  assert false, 'anon must not read matches';
exception when insufficient_privilege then null;
end $$;

rollback;
