-- ============================================================================
-- 0024_question_translations.sql
-- Optional English translation fields on questions and their answer options.
-- French (question_text, explanation) remains the primary/required language.
-- English fields are null until a translator fills them in.
-- ============================================================================

begin;

alter table public.qcm_questions
  add column if not exists question_text_en text,
  add column if not exists explanation_en    text;

alter table public.qcm_options
  add column if not exists option_text_en text;

commit;
