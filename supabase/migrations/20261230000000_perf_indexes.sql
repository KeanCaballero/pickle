-- Performance indexes (Track 1):
-- 1. Group-scoped match feeds & standings ordered by finished_at
-- 2. Global completed-match history ordered by finished_at
-- 3. Realtime kudos feed ordered by created_at desc
-- Note: public.match_events(match_id, seq) already has a unique constraint/index in initial_schema.sql.

create index if not exists matches_group_status_finished_idx
  on public.matches (group_id, status, finished_at desc);

create index if not exists matches_status_finished_idx
  on public.matches (status, finished_at desc)
  where status = 'completed';

create index if not exists player_kudos_created_at_idx
  on public.player_kudos (created_at desc);
