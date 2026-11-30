-- ============================================================================
-- 0019_course_telegram.sql
-- Optional Telegram group invite link per course. Enrolled students see a
-- "Join the course group" button; the instructor gates entry via Telegram's
-- "Approve new members" setting on their side.
-- ============================================================================

begin;

alter table public.courses
  add column if not exists telegram_url text;

commit;
