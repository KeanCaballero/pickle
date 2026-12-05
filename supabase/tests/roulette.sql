-- Checks for 20261205230000_m4_shared_roulette.sql. Run with execute_sql;
-- everything is rolled back. Any failed assert aborts with its message.
-- r1 = organizer, r2 = member, r3 = not in the group.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000021', 'r1@pickle.invalid'),
  ('00000000-0000-4000-8000-000000000022', 'r2@pickle.invalid'),
  ('00000000-0000-4000-8000-000000000023', 'r3@pickle.invalid');
insert into public.players (id, display_name, avatar) values
  ('00000000-0000-4000-8000-000000000021', 'R1', 'a'),
  ('00000000-0000-4000-8000-000000000022', 'R2', 'b'),
  ('00000000-0000-4000-8000-000000000023', 'R3', 'c');
insert into public.groups (id, name, created_by) values
  ('00000000-0000-4000-9000-000000000021', 'RG', '00000000-0000-4000-8000-000000000021');
insert into public.group_members (group_id, player_id, role) values
  ('00000000-0000-4000-9000-000000000021', '00000000-0000-4000-8000-000000000021', 'host'),
  ('00000000-0000-4000-9000-000000000021', '00000000-0000-4000-8000-000000000022', 'member');
insert into public.matches (id, group_id, created_by, scorer_id, format, status, target_points, win_by, created_at, started_at)
values ('00000000-0000-4000-a000-000000000021', '00000000-0000-4000-9000-000000000021',
        '00000000-0000-4000-8000-000000000022', '00000000-0000-4000-8000-000000000022',
        'singles', 'active', 11, 2, now(), now());

create temp table t (k text primary key, v text);
grant all on t to authenticated;

set local role authenticated;

-- r1 opens a session
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000021","role":"authenticated"}', true);
insert into t values ('sid', public.roulette_open('00000000-0000-4000-9000-000000000021',
  '{"target":11,"session":{"format":"doubles","mode":"random","courts":[{"teams":null,"matchId":null}],"queue":[],"leaving":[],"started":false}}')::text);

-- a second active session for the group is refused
do $$
declare refused boolean := false;
begin
  begin
    perform public.roulette_open('00000000-0000-4000-9000-000000000021', '{}');
  exception when unique_violation then refused := true;
  end;
  assert refused, 'one active session per group';
end $$;

-- r2 (member) reads it and saves a change at version 1
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000022","role":"authenticated"}', true);
do $$ begin
  assert (select count(*) from public.roulette_sessions) = 1, 'a member sees the session';
  assert public.roulette_save((select v::uuid from t where k = 'sid'), 1,
    '{"target":11,"session":{"format":"doubles","mode":"random","courts":[{"teams":null,"matchId":null}],"queue":["x"],"leaving":[],"started":false}}') = 2,
    'save returns the new version';
end $$;

-- a stale version is refused with 40001
do $$
declare refused boolean := false;
begin
  begin
    perform public.roulette_save((select v::uuid from t where k = 'sid'), 1, '{}');
  exception when serialization_failure then refused := true;
  end;
  assert refused, 'stale version refused';
end $$;

-- a member cannot change the settings (target)
do $$
declare refused boolean := false;
begin
  begin
    perform public.roulette_save((select v::uuid from t where k = 'sid'), 2,
      '{"target":21,"session":{"format":"doubles","mode":"random","courts":[{"teams":null,"matchId":null}],"queue":[],"leaving":[],"started":false}}');
  exception when insufficient_privilege then refused := true;
  end;
  assert refused, 'member cannot change settings';
end $$;

-- a member cannot hand over or end
do $$
declare refused int := 0;
begin
  begin perform public.roulette_handover((select v::uuid from t where k = 'sid'), '00000000-0000-4000-8000-000000000022');
  exception when insufficient_privilege then refused := refused + 1; end;
  begin perform public.roulette_end((select v::uuid from t where k = 'sid'));
  exception when insufficient_privilege then refused := refused + 1; end;
  assert refused = 2, 'member cannot hand over or end';
end $$;

-- r3 (not in the group) sees nothing and cannot save
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000023","role":"authenticated"}', true);
do $$
declare refused boolean := false;
begin
  assert (select count(*) from public.roulette_sessions) = 0, 'outsider sees nothing';
  begin
    perform public.roulette_save((select v::uuid from t where k = 'sid'), 2, '{}');
  exception when insufficient_privilege then refused := true;
  end;
  assert refused, 'outsider cannot save';
end $$;

-- the organizer may take over a match a player started in the group
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000021","role":"authenticated"}', true);
select public.take_over_scoring('00000000-0000-4000-a000-000000000021');
do $$ begin
  assert (select scorer_id from public.matches where id = '00000000-0000-4000-a000-000000000021') = '00000000-0000-4000-8000-000000000021',
    'session organizer took over';
end $$;

-- organizer hands over to r2, who can then end it
select public.roulette_handover((select v::uuid from t where k = 'sid'), '00000000-0000-4000-8000-000000000022');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000022","role":"authenticated"}', true);
select public.roulette_end((select v::uuid from t where k = 'sid'));
do $$ begin
  assert (select status from public.roulette_sessions) = 'ended', 'new organizer ended it';
end $$;

-- no direct writes
do $$
declare refused boolean := false;
begin
  begin
    update public.roulette_sessions set version = 99;
  exception when insufficient_privilege then refused := true;
  end;
  assert refused, 'no direct update';
end $$;

reset role;
select 'roulette.sql: all checks passed' as result;
rollback;
