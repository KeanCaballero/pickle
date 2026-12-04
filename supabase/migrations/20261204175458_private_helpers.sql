-- Move the RLS helper functions out of the exposed `public` schema so they
-- are not callable as /rest/v1/rpc endpoints (advisor 0029), and index the
-- two foreign keys the performance advisor flagged.
--
-- take_over_scoring stays in `public` on purpose: it IS an API endpoint,
-- guarded by auth.uid() and roster membership inside the function.
--
-- ROLLBACK: recreate public.is_member()/is_admin() from the initial migration,
-- point the policies back at them, then drop schema private cascade.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create function private.is_member() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.players where id = (select auth.uid()));
$$;

create function private.is_admin() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.app_admins where player_id = (select auth.uid()));
$$;

revoke execute on function private.is_member(), private.is_admin() from public, anon;
grant execute on function private.is_member(), private.is_admin() to authenticated;

alter policy "players: read" on public.players
  using (id = (select auth.uid()) or (select private.is_member()));
alter policy "matches: read" on public.matches
  using ((select private.is_member()));
alter policy "matches: create as scorer" on public.matches
  with check ((select private.is_member()) and created_by = (select auth.uid()) and scorer_id = (select auth.uid()));
alter policy "match_players: read" on public.match_players
  using ((select private.is_member()));
alter policy "match_players: creator adds roster" on public.match_players
  with check ((select private.is_member()) and exists (
    select 1 from public.matches m where m.id = match_id and m.created_by = (select auth.uid())));
alter policy "match_events: read" on public.match_events
  using ((select private.is_member()));
alter policy "match_events: scorer appends" on public.match_events
  with check (
    (select private.is_member())
    and user_id = (select auth.uid())
    and exists (select 1 from public.matches m where m.id = match_id and m.scorer_id = (select auth.uid())));

drop function public.is_member();
drop function public.is_admin();

create index match_events_user_idx on public.match_events (user_id);
create index matches_created_by_idx on public.matches (created_by);
