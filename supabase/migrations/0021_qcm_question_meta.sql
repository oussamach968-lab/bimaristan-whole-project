-- ============================================================================
-- 0021_qcm_question_meta.sql
-- Adds exam_year (e.g. "2026") and session_type ("regular" | "rattrapage")
-- to qcm_questions so admins/mods can tag each question with its source exam.
-- ============================================================================

begin;

do $$ begin
  if not exists (select 1 from pg_type where typname = 'session_type') then
    create type public.session_type as enum ('regular', 'rattrapage');
  end if;
end $$;

alter table public.qcm_questions
  add column if not exists exam_year    text,
  add column if not exists session_type public.session_type;

commit;
