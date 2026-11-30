-- ============================================================================
-- 0011_courses_year.sql
-- Adds a simple "study year" tag to courses (fixed list, not tied to faculties):
--   1st YEAR | 2nd YEAR | 3rd YEAR | 4th YEAR | 5th YEAR | 6th YEAR | Resident
--
-- Stored as plain text (nullable) so existing courses are unaffected and the
-- instructor can pick from a fixed list in the UI.
-- Run AFTER existing migrations.
-- ============================================================================

begin;

alter table public.courses
  add column if not exists study_year text;

create index if not exists idx_courses_study_year on public.courses (study_year);

commit;
