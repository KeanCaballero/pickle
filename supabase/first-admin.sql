-- Run ONCE in the Supabase SQL editor after you've created your own profile
-- in the app. Replace the id with your player id, found with:
--   select id, display_name from public.players order by created_at;
-- Not a migration: it names a real person, so it never lives in migrations/.
insert into public.app_admins (player_id) values ('00000000-0000-0000-0000-000000000000');
