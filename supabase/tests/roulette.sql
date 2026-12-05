-- Checks for 20261205230000_m4_shared_roulette.sql and 20261206000000_m5_roulette_rules.sql. Run with execute_sql;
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
    '{"target":11,"session":{"format":"doubles","mode":"random","courts":[{"teams":null,"matchId":null}],"queue":["00000000-0000-4000-8000-000000000022"],"leaving":[],"started":false}}') = 2,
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

-- M5 rules. The organizer sets a board: court a+b v c+d (not started), line r2 then e.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000021","role":"authenticated"}', true);
select public.roulette_save((select v::uuid from t where k = 'sid'), 2,
  '{"target":11,"session":{"format":"doubles","mode":"random","courts":[{"teams":{"A":["a","b"],"B":["c","d"]},"matchId":null}],"queue":["00000000-0000-4000-8000-000000000022","e"],"leaving":[],"started":false}}');

-- a member can't add someone else, reorder the line, re-shuffle a court they aren't on, or mark someone leaving
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000022","role":"authenticated"}', true);
do $$
declare
  refused int := 0;
  bad text[] := array[
    '{"target":11,"session":{"format":"doubles","mode":"random","courts":[{"teams":{"A":["a","b"],"B":["c","d"]},"matchId":null}],"queue":["00000000-0000-4000-8000-000000000022","e","f"],"leaving":[],"started":false}}',
    '{"target":11,"session":{"format":"doubles","mode":"random","courts":[{"teams":{"A":["a","b"],"B":["c","d"]},"matchId":null}],"queue":["e","00000000-0000-4000-8000-000000000022"],"leaving":[],"started":false}}',
    '{"target":11,"session":{"format":"doubles","mode":"random","courts":[{"teams":{"A":["a","c"],"B":["b","d"]},"matchId":null}],"queue":["00000000-0000-4000-8000-000000000022","e"],"leaving":[],"started":false}}',
    '{"target":11,"session":{"format":"doubles","mode":"random","courts":[{"teams":{"A":["a","b"],"B":["c","d"]},"matchId":null}],"queue":["00000000-0000-4000-8000-000000000022","e"],"leaving":["a"],"started":false}}'
  ];
  b text;
begin
  foreach b in array bad loop
    begin
      perform public.roulette_save((select v::uuid from t where k = 'sid'), 3, b::jsonb);
    exception when insufficient_privilege then refused := refused + 1;
    end;
  end loop;
  assert refused = 4, format('member rule breaches refused: %s of 4', refused);
  -- but they can take themselves out of the line
  assert public.roulette_save((select v::uuid from t where k = 'sid'), 3,
    '{"target":11,"session":{"format":"doubles","mode":"random","courts":[{"teams":{"A":["a","b"],"B":["c","d"]},"matchId":null}],"queue":["e"],"leaving":[],"started":false}}') = 4,
    'member removes themselves';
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

-- Every action a member can take passes the M5 rules (states made by the app's
-- own applyAction, p1..p10 as players). A wrongly refused action is dropped
-- silently by the app, so these matter as much as the refusals above.
do $$ begin
  assert private.roulette_rule_breach('{"format":"doubles","mode":"random","courts":[{"teams":{"A":["p8","p6"],"B":["p2","p4"]},"matchId":null},{"teams":{"A":["p9","p5"],"B":["p7","p3"]},"matchId":null}],"queue":["p1"],"leaving":[],"started":false}', '{"format":"doubles","mode":"random","courts":[{"teams":{"A":["p8","p6"],"B":["p2","p4"]},"matchId":"m1"},{"teams":{"A":["p9","p5"],"B":["p7","p3"]},"matchId":null}],"queue":["p1"],"leaving":[],"started":true}', 'p6') is null, 'allowed: attach own court';
  assert private.roulette_rule_breach('{"format":"doubles","mode":"random","courts":[{"teams":{"A":["p8","p6"],"B":["p2","p4"]},"matchId":"m1"},{"teams":{"A":["p9","p5"],"B":["p7","p3"]},"matchId":null}],"queue":["p1"],"leaving":[],"started":true}', '{"format":"doubles","mode":"random","courts":[{"teams":{"A":["p6","p8"],"B":["p4","p1"]},"matchId":null},{"teams":{"A":["p9","p5"],"B":["p7","p3"]},"matchId":null}],"queue":["p2"],"leaving":[],"started":true}', 'p6') is null, 'allowed: next own court';
  assert private.roulette_rule_breach('{"format":"doubles","mode":"random","courts":[{"teams":{"A":["p8","p6"],"B":["p2","p4"]},"matchId":"m1"},{"teams":{"A":["p9","p5"],"B":["p7","p3"]},"matchId":null}],"queue":["p1"],"leaving":[],"started":true}', '{"format":"doubles","mode":"random","courts":[{"teams":{"A":["p8","p6"],"B":["p2","p4"]},"matchId":"m1"},{"teams":{"A":["p9","p5"],"B":["p7","p3"]},"matchId":null}],"queue":["p1"],"leaving":["p2"],"started":true}', 'p2') is null, 'allowed: mark self leaving on started court';
  assert private.roulette_rule_breach('{"format":"doubles","mode":"random","courts":[{"teams":{"A":["p8","p6"],"B":["p2","p4"]},"matchId":"m1"},{"teams":{"A":["p9","p5"],"B":["p7","p3"]},"matchId":null}],"queue":["p1"],"leaving":["p2"],"started":true}', '{"format":"doubles","mode":"random","courts":[{"teams":{"A":["p6","p4"],"B":["p8","p1"]},"matchId":null},{"teams":{"A":["p9","p5"],"B":["p7","p3"]},"matchId":null}],"queue":[],"leaving":[],"started":true}', 'p6') is null, 'allowed: next with a teammate leaving';
  assert private.roulette_rule_breach('{"format":"doubles","mode":"random","courts":[{"teams":{"A":["p8","p6"],"B":["p2","p4"]},"matchId":null},{"teams":{"A":["p9","p5"],"B":["p7","p3"]},"matchId":null}],"queue":["p1"],"leaving":[],"started":false}', '{"format":"doubles","mode":"random","courts":[{"teams":{"A":["p8","p6"],"B":["p2","p4"]},"matchId":null},{"teams":{"A":["p1","p7"],"B":["p5","p3"]},"matchId":null}],"queue":[],"leaving":[],"started":false}', 'p9') is null, 'allowed: remove self from unstarted court';
  assert private.roulette_rule_breach('{"format":"doubles","mode":"random","courts":[{"teams":{"A":["p8","p6"],"B":["p2","p4"]},"matchId":null},{"teams":{"A":["p9","p5"],"B":["p7","p3"]},"matchId":null}],"queue":["p1"],"leaving":[],"started":false}', '{"format":"doubles","mode":"random","courts":[{"teams":{"A":["p8","p6"],"B":["p2","p4"]},"matchId":null},{"teams":{"A":["p9","p5"],"B":["p7","p3"]},"matchId":null}],"queue":["p1","p10"],"leaving":[],"started":false}', 'p10') is null, 'allowed: add self';
  assert private.roulette_rule_breach('{"format":"doubles","mode":"random","courts":[{"teams":{"A":["p4","p5"],"B":["p3","p7"]},"matchId":null},{"teams":null,"matchId":null}],"queue":["p1","p6","p2"],"leaving":[],"started":false}', '{"format":"doubles","mode":"random","courts":[{"teams":{"A":["p4","p5"],"B":["p3","p7"]},"matchId":null},{"teams":{"A":["p6","p8"],"B":["p1","p2"]},"matchId":null}],"queue":[],"leaving":[],"started":false}', 'p8') is null, 'allowed: add self fills an empty court';
  assert private.roulette_rule_breach('{"format":"doubles","mode":"random","courts":[{"teams":{"A":["p8","p6"],"B":["p2","p4"]},"matchId":null},{"teams":{"A":["p9","p5"],"B":["p7","p3"]},"matchId":null}],"queue":["p1"],"leaving":[],"started":false}', '{"format":"doubles","mode":"random","courts":[{"teams":{"A":["p8","p6"],"B":["p2","p4"]},"matchId":null},{"teams":{"A":["p9","p5"],"B":["p7","p3"]},"matchId":null}],"queue":[],"leaving":[],"started":false}', 'p1') is null, 'allowed: remove self from line';
end $$;

select 'roulette.sql: all checks passed' as result;
rollback;
