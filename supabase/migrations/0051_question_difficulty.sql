-- 0051: how hard is each question? ("62% of students got this right")
-- Safe to run more than once. Changes no data and no existing table except for
-- one extra index. Needs 0044 first (admin_role()).
--
-- * qcm_question_success(ids): for each question, how many different students
--   answered it and how many of them got it fully right. Each student counts
--   ONCE per question (their latest answer), and a question left blank does
--   not count as wrong. The app calls it with the server key only.
-- * admin_hard_questions(): the same numbers for admins, sorted from the
--   hardest question to the easiest, with the place of the question so the
--   page can link to where it is edited.
--
-- Rollback (only if ever needed):
--   drop function if exists public.qcm_question_success(uuid[]);
--   drop function if exists public.admin_hard_questions(int, int, int);
--   drop index if exists public.idx_qcm_answers_question;

create index if not exists idx_qcm_answers_question
  on public.qcm_attempt_answers (question_id);

create or replace function public.qcm_question_success(p_ids uuid[])
returns table (question_id uuid, students int, correct int)
language sql
stable
security definer
set search_path = public
as $$
  with last_answer as (
    select distinct on (a.user_id, ans.question_id)
           ans.question_id, ans.is_correct
    from public.qcm_attempt_answers ans
    join public.qcm_attempts a
      on a.id = ans.attempt_id and a.status = 'submitted' and a.user_id is not null
    where ans.question_id = any (p_ids)
      and exists (
        select 1 from public.qcm_attempt_selected_options so
        where so.attempt_id = ans.attempt_id and so.question_id = ans.question_id
      )
    order by a.user_id, ans.question_id, ans.answered_at desc nulls last
  )
  select la.question_id,
         count(*)::int,
         (count(*) filter (where la.is_correct))::int
  from last_answer la
  group by la.question_id
$$;

revoke all on function public.qcm_question_success(uuid[]) from public, anon, authenticated;
grant execute on function public.qcm_question_success(uuid[]) to service_role;

create or replace function public.admin_hard_questions(
  p_min_students int default 20,
  p_limit int default 25,
  p_offset int default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_min    int := greatest(1, least(coalesce(p_min_students, 20), 10000));
  v_limit  int := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset int := greatest(0, coalesce(p_offset, 0));
  v_total  int;
  v_items  jsonb;
begin
  if public.admin_role() is null then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  with stats as (
    select t.question_id, count(*)::int as students,
           (count(*) filter (where t.is_correct))::int as correct
    from (
      select distinct on (a.user_id, ans.question_id)
             ans.question_id, ans.is_correct
      from public.qcm_attempt_answers ans
      join public.qcm_attempts a
        on a.id = ans.attempt_id and a.status = 'submitted' and a.user_id is not null
      where exists (
        select 1 from public.qcm_attempt_selected_options so
        where so.attempt_id = ans.attempt_id and so.question_id = ans.question_id
      )
      order by a.user_id, ans.question_id, ans.answered_at desc nulls last
    ) t
    group by t.question_id
    having count(*) >= v_min
  ),
  page as (
    select
      h.question_id,
      q.question_text::text                       as question_text,
      q.is_active                                 as is_active,
      q.lesson_id,
      l.title::text                               as lesson_title,
      m.id                                        as specialty_id,
      m.title::text                               as specialty_title,
      un.id                                       as unit_id,
      un.year_id,
      y.faculty_id,
      h.students,
      h.correct,
      round(100.0 * h.correct / h.students)::int  as pct
    from stats h
    join public.qcm_questions q on q.id = h.question_id
    left join public.qcm_lessons l on l.id = q.lesson_id
    left join public.qcm_modules m on m.id = l.module_id
    left join public.qcm_units un on un.id = m.unit_id
    left join public.qcm_years y on y.id = un.year_id
    order by round(100.0 * h.correct / h.students) asc, h.students desc
    limit v_limit offset v_offset
  )
  select (select count(*)::int from stats),
         coalesce(jsonb_agg(row_to_json(page)::jsonb order by page.pct asc, page.students desc), '[]'::jsonb)
    into v_total, v_items
  from page;

  return jsonb_build_object('total', v_total, 'items', v_items);
end;
$$;

revoke all on function public.admin_hard_questions(int, int, int) from public, anon;
grant execute on function public.admin_hard_questions(int, int, int) to authenticated;
