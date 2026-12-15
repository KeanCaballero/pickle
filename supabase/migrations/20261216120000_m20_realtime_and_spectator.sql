-- M20: Realtime Kudos/VFX publications + read-only public tournament spectator RPC.
-- 100% additive and backward-compatible.

-- 1. Enable Supabase Realtime for player_kudos and players (idempotent)
do $$
begin
  alter publication supabase_realtime add table public.player_kudos;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.players;
exception when duplicate_object then null;
end $$;

-- 2. Read-only spectator snapshot for a tournament by UUID.
-- Exposes only tournament name/bracket/scores and participating players' public
-- display names & avatars. Never exposes PINs, emails, or group join codes.
create or replace function public.public_tournament_view(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t public.tournaments;
  g_name text;
  player_ids uuid[];
  match_ids uuid[];
  players_json jsonb;
  matches_json jsonb;
begin
  select * into t from public.tournaments where id = p_id;
  if not found then
    return null;
  end if;

  select name into g_name from public.groups where id = t.group_id;

  select coalesce(array_agg(distinct pid), '{}')
    into player_ids
    from (
      select (elem ->> 'id')::text as _ignore, (p_val)::uuid as pid
        from jsonb_array_elements(coalesce(t.state -> 'teams', '[]'::jsonb)) as elem,
             jsonb_array_elements_text(coalesce(elem -> 'players', '[]'::jsonb)) as p_val
      union
      select null, s_val::uuid
        from jsonb_array_elements_text(coalesce(t.state -> 'solo', '[]'::jsonb)) as s_val
      union
      select null, unnest(coalesce(t.champion_players, '{}'::uuid[]))
    ) sub
   where pid is not null;

  select coalesce(array_agg(distinct (val ->> 'matchId')::uuid), '{}')
    into match_ids
    from jsonb_each(coalesce(t.state -> 'called', '{}'::jsonb)) as kv(k, val)
   where (val ->> 'matchId') ~ '^[0-9a-fA-F-]{36}$';

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id,
    'display_name', p.display_name,
    'avatar', p.avatar
  )), '[]'::jsonb)
    into players_json
    from public.players p
   where p.id = any(player_ids);

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id,
    'status', m.status,
    'score_a', m.score_a,
    'score_b', m.score_b,
    'winner', m.winner
  )), '[]'::jsonb)
    into matches_json
    from public.matches m
   where m.id = any(match_ids);

  return jsonb_build_object(
    'id', t.id,
    'group_name', coalesce(g_name, 'Group'),
    'status', t.status,
    'version', t.version,
    'updated_at', t.updated_at,
    'state', t.state,
    'champion_players', t.champion_players,
    'players', players_json,
    'matches', matches_json
  );
end;
$$;

revoke execute on function public.public_tournament_view(uuid) from public;
grant execute on function public.public_tournament_view(uuid) to anon, authenticated;
