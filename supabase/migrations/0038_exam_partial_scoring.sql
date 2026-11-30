-- ============================================================================
-- 0038_exam_partial_scoring.sql
-- Exams: "fully correct / partially correct / wrong" scoring.
--
-- THE NEW RULE (per question):
--   * Fully correct : every right option picked, no wrong option  -> scores 1
--   * Partially     : only right options picked, but not all      -> scores
--                     (right picked / right options), e.g. AB when ABC = 2/3
--   * Wrong         : at least ONE wrong option picked            -> scores 0,
--                     even if right options were picked too (ABD when ABC)
--   * Unanswered    : nothing picked                              -> scores 0
--   score = average over all questions x 100.
--
-- WHAT THIS DOES
--   1. Adds exam_attempts.partial_count (empty for attempts finished before this).
--   2. Replaces exam_finalize (the grader), exam_result (student result +
--      correction) and exam_admin_results (admin table) with the new rule.
--
-- SAFE TO RUN: attempts already finished keep the score they already have.
-- Only attempts handed in after this runs use the new rule. No data is deleted.
-- Same function names and signatures, so permissions stay exactly as they are.
-- Run AFTER 0037. Safe to run twice.
--
-- ROLLBACK: re-run the three functions from 0036 (exam_finalize, exam_result,
--   exam_admin_results). The extra column can stay; it is harmless.
-- ============================================================================

begin;

alter table public.exam_attempts add column if not exists partial_count integer;

create or replace function public.exam_finalize(p_attempt uuid, p_status text)
returns void
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  a        public.exam_attempts%rowtype;
  v_total  integer;
  v_sum    numeric;
  v_ok     integer;
  v_none   integer;
  v_part   integer;
begin
  if p_status not in ('submitted', 'expired') then
    raise exception 'bad status';
  end if;

  select * into a from public.exam_attempts where id = p_attempt for update;
  if not found or a.status <> 'in_progress' then
    return;
  end if;

  with per_q as (
    select k.question_id,
           coalesce(ans.option_ids, '{}'::uuid[]) as picked,
           k.correct_option_ids                   as correct
      from public.exam_attempt_keys k
      left join public.exam_attempt_answers ans
        on ans.attempt_id = k.attempt_id and ans.question_id = k.question_id
     where k.attempt_id = p_attempt
  ), calc as (
    select question_id,
           cardinality(picked) as n_picked,
           cardinality(correct) as tc,
           (select count(*) from unnest(picked) x where x = any (correct)) as cp,
           (select count(*) from unnest(picked) x where not (x = any (correct))) as wp
      from per_q
  )
  select count(*),
         -- one wrong option = the whole question scores 0; otherwise right picks / right options
         coalesce(sum(case when n_picked > 0 and wp = 0 and tc > 0
                           then least(1::numeric, cp::numeric / tc) else 0 end), 0),
         count(*) filter (where n_picked > 0 and wp = 0 and cp = tc),
         count(*) filter (where n_picked > 0 and wp = 0 and cp > 0 and cp < tc),
         count(*) filter (where n_picked = 0)
    into v_total, v_sum, v_ok, v_part, v_none
    from calc;

  update public.exam_attempts
     set status           = p_status,
         submitted_at     = case when p_status = 'submitted'
                                 then least(clock_timestamp(), a.deadline_at)
                                 else a.deadline_at end,
         score            = case when v_total > 0 then round(v_sum / v_total * 100, 1) else 0 end,
         correct_count    = v_ok,
         unanswered_count = v_none,
         partial_count    = v_part,
         incorrect_count  = greatest(v_total - v_ok - v_part - v_none, 0)
   where id = p_attempt;
end;
$$;

create or replace function public.exam_result(p_attempt uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_uid      uuid := auth.uid();
  a          public.exam_attempts%rowtype;
  e          public.exams%rowtype;
  v_released boolean;
  v_review   jsonb;
  v_base     jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('status', 'unauthenticated');
  end if;
  select * into a from public.exam_attempts where id = p_attempt and user_id = v_uid;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  if a.status = 'in_progress' and a.deadline_at + interval '5 seconds' < clock_timestamp() then
    perform public.exam_finalize(a.id, 'expired');
    select * into a from public.exam_attempts where id = p_attempt;
  end if;
  if a.status = 'in_progress' then
    return jsonb_build_object('status', 'in_progress');
  end if;

  select * into e from public.exams where id = a.exam_id;
  v_released := public.exam_released(e.id);

  v_base := jsonb_build_object(
    'exam_id', e.id,
    'title', e.title,
    'attempt_no', a.attempt_no,
    'attempt_status', a.status,
    'started_at', a.started_at,
    'submitted_at', a.submitted_at,
    'question_count', a.question_count,
    'allow_review', e.allow_review,
    'results_release', e.results_release,
    'ends_at', e.ends_at
  );

  if not v_released then
    return jsonb_build_object('status', 'pending') || v_base;
  end if;

  if e.allow_review then
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', q.question_id,
             'position', q.position,
             'text', q.question_text,
             'text_en', q.question_text_en,
             'image_url', q.image_url,
             'explanation', q.explanation,
             'explanation_en', q.explanation_en,
             'options', q.options,
             'multiple', q.multiple,
             'correct_option_ids', to_jsonb(k.correct_option_ids),
             'selected', to_jsonb(coalesce(ans.option_ids, '{}'::uuid[])),
             'right_picked', (select count(*) from unnest(coalesce(ans.option_ids, '{}'::uuid[])) x
                               where x = any (k.correct_option_ids)),
             'right_total', cardinality(k.correct_option_ids),
             'result', case
                         when coalesce(cardinality(ans.option_ids), 0) = 0 then 'unanswered'
                         when exists (select 1 from unnest(ans.option_ids) x where not (x = any (k.correct_option_ids))) then 'incorrect'
                         when k.correct_option_ids <@ ans.option_ids then 'correct'
                         else 'partial' end
           ) order by q.position), '[]'::jsonb)
      into v_review
      from public.exam_attempt_questions q
      join public.exam_attempt_keys k
        on k.attempt_id = q.attempt_id and k.question_id = q.question_id
      left join public.exam_attempt_answers ans
        on ans.attempt_id = q.attempt_id and ans.question_id = q.question_id
     where q.attempt_id = a.id;
  end if;

  return jsonb_build_object(
           'status', 'ok',
           'score', a.score,
           'correct_count', a.correct_count,
           'incorrect_count', a.incorrect_count,
           'partial_count', a.partial_count,
           'unanswered_count', a.unanswered_count,
           'review', v_review
         ) || v_base;
end;
$$;

create or replace function public.exam_admin_results(p_exam_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  e          public.exams%rowtype;
  v_stats    jsonb;
  v_rows     jsonb;
  v_eligible integer;
begin
  if not public.is_super_admin() then
    raise exception 'Only admins can see exam results.' using errcode = 'insufficient_privilege';
  end if;
  select * into e from public.exams where id = p_exam_id;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  perform public.exam_expire_due(null, p_exam_id);

  select count(*) into v_eligible
    from public.student_profiles sp
    join public.users u on u.id = sp.user_id
   where u.role::text = 'student'
     and sp.academic_completed_at is not null
     and sp.program_year_id in (select g.program_year_id from public.exam_groups g where g.exam_id = p_exam_id);

  select jsonb_build_object(
           'eligible_students', v_eligible,
           'participants', count(distinct a.user_id),
           'finished', count(*) filter (where a.status <> 'in_progress'),
           'in_progress', count(*) filter (where a.status = 'in_progress'),
           'avg_score', round(avg(a.score) filter (where a.status <> 'in_progress'), 1),
           'min_score', min(a.score) filter (where a.status <> 'in_progress'),
           'max_score', max(a.score) filter (where a.status <> 'in_progress')
         )
    into v_stats
    from public.exam_attempts a
   where a.exam_id = p_exam_id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'attempt_id', a.id,
           'user_id', a.user_id,
           'name', coalesce(nullif(btrim(u.full_name), ''), 'Student'),
           'email', u.email,
           'attempt_no', a.attempt_no,
           'status', a.status,
           'started_at', a.started_at,
           'submitted_at', a.submitted_at,
           'score', a.score,
           'correct_count', a.correct_count,
           'incorrect_count', a.incorrect_count,
           'partial_count', a.partial_count,
           'unanswered_count', a.unanswered_count,
           'question_count', a.question_count,
           'extra_attempts', coalesce(rt.extra_attempts, 0)
         ) order by a.started_at desc), '[]'::jsonb)
    into v_rows
    from public.exam_attempts a
    join public.users u on u.id = a.user_id
    left join public.exam_retakes rt on rt.exam_id = a.exam_id and rt.user_id = a.user_id
   where a.exam_id = p_exam_id;

  return jsonb_build_object(
    'status', 'ok',
    'exam', jsonb_build_object('id', e.id, 'title', e.title, 'status', e.status,
                               'duration_minutes', e.duration_minutes, 'max_attempts', e.max_attempts),
    'stats', v_stats,
    'rows', v_rows
  );
end;
$$;

commit;
