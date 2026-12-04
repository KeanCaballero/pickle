-- Reclub-style membership: anyone can create a profile, but group data is
-- only visible once they join with the group code.
--
-- - players.joined_at: null = has a profile, not in the group yet.
-- - private.is_member() now requires joined_at, so every members-only policy
--   (players, matches, rosters, events) follows automatically.
-- - Only the join-group / create-profile Edge Functions set joined_at
--   (service role). Players can't: the column has no client UPDATE grant.
--
-- ROLLBACK: recreate private.is_member() without the joined_at check, then
--   alter table public.players drop column joined_at;
-- (Before that, decide what non-member profiles should become.)

alter table public.players add column joined_at timestamptz;

create or replace function private.is_member() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.players
     where id = (select auth.uid()) and joined_at is not null
  );
$$;
