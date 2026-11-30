-- ============================================================================
-- 0040_mistakes_notebook.sql
-- Mistakes notebook: the full list of the signed-in student's mistakes.
--
-- ADDITIVE ONLY. Creates ONE new function. It changes no table and no existing
-- function. Safe to re-run. Run AFTER 0032 (analytics) and 0039 (flashcards).
--
-- A MISTAKE is exactly what the dashboard card already counts (0032):
--   a question whose most recent submitted answer was not fully correct.
--   Answer it fully correctly later and it leaves the list on its own.
-- This function uses the same rule, so the dashboard card and the notebook
-- always agree.
--
-- WHO CAN CALL IT: signed-in students, for their own answers only (it is bound
-- to auth.uid(); no user id is accepted from the browser).
--
--   qcm_mistakes_list(p_module, p_limit, p_offset) returns jsonb:
--     total_all  all mistakes of the student
--     total      mistakes matching the module filter
--     modules    [{id, title, count}] for the filter menu (over all mistakes)
--     items      one page of mistakes, newest first, with the student's own
--                answer, the correct answer, the explanation (FR/EN) and the
--                ids of the student's flashcard decks that already hold it
--
-- ROLLBACK:  drop function if exists public.qcm_mistakes_list(uuid, integer, integer);
-- ============================================================================

begin;

create or replace function public.qcm_mistakes_list(
  p_module uuid    default null,
  p_limit  integer default 50,
  p_offset integer default 0
)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with latest as (
    select distinct on (ans.question_id)
           ans.attempt_id,
           ans.question_id,
           ans.is_correct,
           coalesce(ans.answered_at, a.submitted_at) as answered_at
    from public.qcm_attempt_answers ans
    join public.qcm_attempts a on a.id = ans.attempt_id
    where a.user_id = auth.uid()
      and a.status = 'submitted'
    order by ans.question_id,
             coalesce(ans.answered_at, a.submitted_at) desc,
             ans.attempt_id desc
  ),
  wrong as (
    select l.attempt_id, l.question_id, l.answered_at, m.id as module_id
    from latest l
    join public.qcm_questions q on q.id = l.question_id
    left join public.qcm_lessons ls on ls.id = q.lesson_id
    left join public.qcm_modules m  on m.id = ls.module_id
    where not l.is_correct
  ),
  filtered as (
    select * from wrong
    where p_module is null or module_id = p_module
  ),
  page as (
    select * from filtered
    order by answered_at desc, question_id
    limit least(greatest(coalesce(p_limit, 50), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select jsonb_build_object(
    'total_all', (select count(*) from wrong),
    'total',     (select count(*) from filtered),
    'modules', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.module_id, 'title', x.title, 'count', x.n)
                       order by x.n desc, x.title)
      from (
        select w.module_id, coalesce(m.title, 'Other') as title, count(*) as n
        from wrong w
        left join public.qcm_modules m on m.id = w.module_id
        group by w.module_id, m.title
      ) x
    ), '[]'::jsonb),
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'question_id',      pg.question_id,
          'question_text',    q.question_text,
          'question_text_en', q.question_text_en,
          'explanation',      q.explanation,
          'explanation_en',   q.explanation_en,
          'answered_at',      pg.answered_at,
          'module_id',        m.id,
          'module_title',     m.title,
          'lesson_title',     ls.title,
          'unit_title',       u.title,
          'year_label',       y.label,
          'faculty_name',     f.name,
          'selected', coalesce((
            select jsonb_agg(jsonb_build_object('text', o.option_text, 'text_en', o.option_text_en)
                             order by o.sort_order)
            from public.qcm_attempt_selected_options s
            join public.qcm_options o on o.id = s.option_id
            where s.attempt_id = pg.attempt_id and s.question_id = pg.question_id
          ), '[]'::jsonb),
          'correct', coalesce((
            select jsonb_agg(jsonb_build_object('text', o.option_text, 'text_en', o.option_text_en)
                             order by o.sort_order)
            from public.qcm_options o
            where o.question_id = pg.question_id and o.is_correct
          ), '[]'::jsonb),
          'deck_ids', coalesce((
            select jsonb_agg(c.deck_id)
            from public.flashcards c
            where c.user_id = auth.uid() and c.source_question_id = pg.question_id
          ), '[]'::jsonb)
        )
        order by pg.answered_at desc, pg.question_id
      )
      from page pg
      join public.qcm_questions q on q.id = pg.question_id
      left join public.qcm_lessons ls  on ls.id = q.lesson_id
      left join public.qcm_modules m   on m.id = ls.module_id
      left join public.qcm_units u     on u.id = m.unit_id
      left join public.qcm_years y     on y.id = u.year_id
      left join public.qcm_faculties f on f.id = y.faculty_id
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.qcm_mistakes_list(uuid, integer, integer) from public, anon;
grant execute on function public.qcm_mistakes_list(uuid, integer, integer) to authenticated;

notify pgrst, 'reload schema';

commit;
