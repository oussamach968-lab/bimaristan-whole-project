-- ============================================================================
-- 0001a_extend_role_enum.sql   ***RUN THIS FIRST, ON ITS OWN***
-- Postgres requires new enum values to be committed before they can be used.
-- Run this file by itself, then run 0001b (and the rest).
-- ============================================================================
alter type public.user_role add value if not exists 'mod';
alter type public.user_role add value if not exists 'super_admin';
