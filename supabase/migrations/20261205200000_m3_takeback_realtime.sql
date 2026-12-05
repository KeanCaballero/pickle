-- M3: the organizer can take a court back, and spectators get live updates.
--
-- 1. take_over_scoring: besides a player on the match's roster, the match's
--    creator (the organizer who started it from Roulette) may become the
--    scorer again — e.g. the player scoring it lost signal. Still one scorer at
--    a time; the previous scorer's late events clash on (match_id, seq) and are
--    REJECTED, exactly as before.
-- 2. Realtime: add matches and match_events to the supabase_realtime
--    publication. Row Level Security still decides which rows each spectator
--    receives (group members only), so nothing new becomes visible.
--
-- ROLLBACK:
--   alter publication supabase_realtime drop table public.match_events, public.matches;
--   then re-run the take_over_scoring definition from 20261204175412_initial_schema.sql.

create or replace function public.take_over_scoring(p_match uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  update public.matches m
     set scorer_id = me
   where m.id = p_match
     and m.status <> 'completed'
     and (
       m.created_by = me
       or exists (select 1 from public.match_players mp where mp.match_id = p_match and mp.player_id = me)
     );
  if not found then
    raise exception 'cannot take over this match' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public.take_over_scoring(uuid) from public, anon;
grant execute on function public.take_over_scoring(uuid) to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'matches') then
    alter publication supabase_realtime add table public.matches;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'match_events') then
    alter publication supabase_realtime add table public.match_events;
  end if;
end;
$$;
