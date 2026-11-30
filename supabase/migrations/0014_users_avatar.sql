-- ============================================================================
-- 0014_users_avatar.sql
-- Adds an avatar_url to users so students can set a profile picture
-- (stored as an image URL). Safe: nullable text column.
-- Run AFTER existing migrations.
-- ============================================================================

begin;

alter table public.users
  add column if not exists avatar_url text;

commit;
