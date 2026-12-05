-- M5: the Roulette rules the app enforces, now also on the server.
-- A save by anyone but the organizer may only:
--   * add or remove the caller (nobody else joins or leaves the session,
--     except players already marked as leaving when their court finishes);
--   * mark only the caller as leaving;
--   * change courts the caller is on, or fill empty ones (no re-shuffle of
--     other courts);
--   * keep the line in order (nobody jumps ahead).
-- Anything else raises 42501, which the app already shows as "denied".

-- Everyone on a court or in the line.
create function private.roulette_people(s jsonb) returns setof text
language sql immutable set search_path = ''
as $$
  select jsonb_array_elements_text(c -> 'teams' -> 'A') from jsonb_array_elements(s -> 'courts') c where jsonb_typeof(c -> 'teams') = 'object'
  union all
  select jsonb_array_elements_text(c -> 'teams' -> 'B') from jsonb_array_elements(s -> 'courts') c where jsonb_typeof(c -> 'teams') = 'object'
  union all
  select jsonb_array_elements_text(s -> 'queue')
$$;

-- Why a non-organizer's change from `old` to `new` breaks a rule, or null.
create function private.roulette_rule_breach(old jsonb, new jsonb, me text) returns text
language plpgsql immutable set search_path = ''
as $$
declare
  i int;
  oc jsonb;
  old_q text[];
  new_q text[];
begin
  -- only the caller joins or leaves (players already marked leaving may drop out)
  if exists (
    (select p from private.roulette_people(old) p except select p from private.roulette_people(new) p)
    union
    (select p from private.roulette_people(new) p except select p from private.roulette_people(old) p)
    except select me
    except select jsonb_array_elements_text(coalesce(old -> 'leaving', '[]'))
  ) then
    return 'only the organizer adds or removes other players';
  end if;

  -- only the caller is newly marked as leaving
  if exists (
    select jsonb_array_elements_text(coalesce(new -> 'leaving', '[]'))
    except select jsonb_array_elements_text(coalesce(old -> 'leaving', '[]'))
    except select me
  ) then
    return 'only the organizer marks other players as leaving';
  end if;

  -- a filled court the caller isn't on stays as it was
  for i in 0 .. jsonb_array_length(old -> 'courts') - 1 loop
    oc := old -> 'courts' -> i;
    if jsonb_typeof(oc -> 'teams') = 'object'
       and not (me = any (array(select jsonb_array_elements_text(oc -> 'teams' -> 'A') union all
                                select jsonb_array_elements_text(oc -> 'teams' -> 'B'))))
       and (new -> 'courts' -> i) is distinct from oc then
      return 'only the organizer changes a court you are not on';
    end if;
  end loop;

  -- the line keeps its order: whoever was waiting and still is, in the same order
  old_q := array(select q from jsonb_array_elements_text(old -> 'queue') with ordinality a(q, n)
                 where q in (select jsonb_array_elements_text(new -> 'queue')) order by n);
  new_q := array(select q from jsonb_array_elements_text(new -> 'queue') with ordinality a(q, n)
                 where q in (select jsonb_array_elements_text(old -> 'queue')) order by n);
  if old_q is distinct from new_q then
    return 'only the organizer changes the order of the line';
  end if;

  return null;
end;
$$;

create or replace function public.roulette_save(p_session uuid, p_version int, p_state jsonb) returns int
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  s public.roulette_sessions;
  breach text;
begin
  select * into s from public.roulette_sessions where id = p_session for update;
  if not found or s.status <> 'active' or me is null or not private.is_member_of(s.group_id) then
    raise exception 'cannot change this session' using errcode = '42501';
  end if;
  if s.version <> p_version then
    raise exception 'session changed, reload' using errcode = '40001';
  end if;
  if me <> s.organizer_id then
    if s.state -> 'target' is distinct from p_state -> 'target'
    or s.state -> 'session' -> 'format' is distinct from p_state -> 'session' -> 'format'
    or s.state -> 'session' -> 'mode' is distinct from p_state -> 'session' -> 'mode'
    or jsonb_array_length(s.state -> 'session' -> 'courts') is distinct from jsonb_array_length(p_state -> 'session' -> 'courts') then
      raise exception 'only the organizer changes the settings' using errcode = '42501';
    end if;
    breach := private.roulette_rule_breach(s.state -> 'session', p_state -> 'session', me::text);
    if breach is not null then
      raise exception '%', breach using errcode = '42501';
    end if;
  end if;
  update public.roulette_sessions
     set state = p_state, version = s.version + 1, updated_at = now()
   where id = p_session;
  return s.version + 1;
end;
$$;

-- helpers are internal: only roulette_save (security definer) calls them
revoke all on function private.roulette_people(jsonb) from public;
revoke all on function private.roulette_rule_breach(jsonb, jsonb, text) from public;
