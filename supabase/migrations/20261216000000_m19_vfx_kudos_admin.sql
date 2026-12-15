-- M19: Equipped Profile VFX sync, synced Kudos, and Admin audit logging.
-- Additive and backward-compatible with M18 and earlier clients.

-- 1. Equipped Particle FX column on public.players
alter table public.players
  add column if not exists equipped_fx text
  check (equipped_fx is null or char_length(equipped_fx) <= 32);

grant update (display_name, avatar, equipped_fx) on public.players to authenticated;

-- 2. Synced post-game Kudos
create table if not exists public.player_kudos (
  id         text primary key,
  match_id   uuid not null references public.matches (id) on delete cascade,
  from_id    uuid not null references public.players (id) on delete cascade,
  to_id      uuid not null references public.players (id) on delete cascade,
  tag_id     text not null check (char_length(tag_id) between 1 and 32),
  created_at timestamptz not null default now(),
  check (from_id <> to_id)
);

create index if not exists player_kudos_to_idx on public.player_kudos (to_id);
create index if not exists player_kudos_match_from_idx on public.player_kudos (match_id, from_id);

alter table public.player_kudos enable row level security;
revoke all on public.player_kudos from anon, authenticated;
grant select, insert, delete on public.player_kudos to authenticated;

create policy "player_kudos: read" on public.player_kudos
  for select to authenticated
  using ((select private.has_profile()));

create policy "player_kudos: give own in match" on public.player_kudos
  for insert to authenticated
  with check (
    from_id = (select auth.uid())
    and exists (
      select 1 from public.match_players mp1
      where mp1.match_id = match_id and mp1.player_id = from_id
    )
    and exists (
      select 1 from public.match_players mp2
      where mp2.match_id = match_id and mp2.player_id = to_id
    )
  );

create policy "player_kudos: retract own" on public.player_kudos
  for delete to authenticated
  using (from_id = (select auth.uid()));

-- 3. Admin audit logs (service role / Edge Functions only)
create table if not exists public.admin_audit_logs (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null references public.players (id) on delete cascade,
  action      text not null check (char_length(action) between 1 and 64),
  target_type text not null check (char_length(target_type) between 1 and 32),
  target_id   text,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists admin_audit_logs_created_idx
  on public.admin_audit_logs (created_at desc);

alter table public.admin_audit_logs enable row level security;
revoke all on public.admin_audit_logs from anon, authenticated;
