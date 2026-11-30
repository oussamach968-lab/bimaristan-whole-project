-- ============================================================================
-- 0032_qcm_analytics.sql
-- Feature 2 (QCM Analytics on the student dashboard) — four READ-ONLY
-- functions. Nothing else: no table, column, policy, index or row is created,
-- changed or deleted. (Your index check showed the existing keys already cover
-- these lookups, so no index is added.)
--
-- HOW THEY STAY PRIVATE
--   * None of them accepts a user id. Every one filters on auth.uid(), the id
--     of the signed-in caller, so a student can only ever get their own data.
--   * EXECUTE is granted to signed-in users only. Anonymous visitors cannot
--     call them.
--   * They run as the function owner (SECURITY DEFINER) so the analytics keep
--     working even if the table policies change, but they only return totals
--     and the caller's own mistakes.
--
-- METRIC DEFINITIONS (also shown on the dashboard)
--   * Only attempts with status 'submitted' count. Abandoned sessions are never
--     saved by the app, so they cannot appear here.
--   * An ANSWERED question is an answer row (qcm_attempt_answers) that has at
--     least one picked option (qcm_attempt_selected_options). An answer row with
--     no picked option is SKIPPED and is reported separately.
--   * CORRECT = is_correct = true, which the app sets only when every correct
--     option was picked and no wrong option was picked (partial credit is NOT
--     correct). This is stricter than the session score.
--   * Every answered response counts, including repeated attempts at the same
--     question. "Different questions" counts each question once.
--   * Days are calendar days in Africa/Algiers (UTC+1, no daylight saving).
--     If you ever change the zone, change it in this file AND in
--     lib/qcm-analytics-config.ts.
--   * Module stats group by the question's lesson's module. Modules are
--     separate rows per faculty, so Sétif and Constantine are never merged
--     even when module names match.
--   * MISTAKES = questions whose most recent answer was not fully correct. This
--     is the same rule the existing flashcards page uses.
--
-- Run AFTER 0031.
--
-- ROLLBACK (removes only these four functions; no data involved):
--   drop function if exists public.qcm_analytics_overview();
--   drop function if exists public.qcm_analytics_daily(integer);
--   drop function if exists public.qcm_analytics_modules();
--   drop function if exists public.qcm_analytics_mistakes(integer);
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Overview numbers
-- ---------------------------------------------------------------------------
create or replace function public.qcm_analytics_overview()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with mine as (
    select ans.question_id,
           ans.is_correct,
           (coalesce(ans.answered_at, a.submitted_at) at time zone 'Africa/Algiers')::date as day,
           exists (
             select 1 from public.qcm_attempt_selected_options s
             where s.attempt_id = ans.attempt_id and s.question_id = ans.question_id
           ) as has_pick
    from public.qcm_attempt_answers ans
    join public.qcm_attempts a on a.id = ans.attempt_id
    where a.user_id = auth.uid()
      and a.status = 'submitted'
  ),
  answered as (select * from mine where has_pick),
  t as (select (now() at time zone 'Africa/Algiers')::date as today)
  select jsonb_build_object(
    'today',              (select today from t),
    'answered',           (select count(*) from answered),
    'correct',            (select count(*) from answered where is_correct),
    'skipped',            (select count(*) from mine where not has_pick),
    'distinct_questions', (select count(distinct question_id) from answered),
    'active_days',        (select count(distinct day) from answered),
    'last7',              (select count(*) from answered, t where day >  t.today - 7),
    'prev7',              (select count(*) from answered, t where day <= t.today - 7 and day > t.today - 14),
    'first_day',          (select min(day) from answered),
    'last_day',           (select max(day) from answered)
  );
$$;

-- ---------------------------------------------------------------------------
-- 2. Answered questions per calendar day (only days with activity)
-- ---------------------------------------------------------------------------
create or replace function public.qcm_analytics_daily(p_days integer default 365)
returns table (activity_day date, answered_count bigint, correct_count bigint)
language sql
stable
security definer
set search_path = public
as $$
  select (coalesce(ans.answered_at, a.submitted_at) at time zone 'Africa/Algiers')::date as activity_day,
         count(*)                                   as answered_count,
         count(*) filter (where ans.is_correct)     as correct_count
  from public.qcm_attempt_answers ans
  join public.qcm_attempts a on a.id = ans.attempt_id
  where a.user_id = auth.uid()
    and a.status = 'submitted'
    and exists (
      select 1 from public.qcm_attempt_selected_options s
      where s.attempt_id = ans.attempt_id and s.question_id = ans.question_id
    )
    and (coalesce(ans.answered_at, a.submitted_at) at time zone 'Africa/Algiers')::date
        > (now() at time zone 'Africa/Algiers')::date - least(greatest(coalesce(p_days, 365), 1), 400)
  group by 1
  order by 1;
$$;

-- ---------------------------------------------------------------------------
-- 3. Performance per module (faculty and year included, never merged by name)
-- ---------------------------------------------------------------------------
create or replace function public.qcm_analytics_modules()
returns table (
  module_id      uuid,
  module_title   text,
  unit_title     text,
  year_label     text,
  faculty_name   text,
  answered_count bigint,
  correct_count  bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select m.id,
         m.title::text,
         u.title::text,
         y.label::text,
         f.name::text,
         count(*),
         count(*) filter (where ans.is_correct)
  from public.qcm_attempt_answers ans
  join public.qcm_attempts a   on a.id = ans.attempt_id
  join public.qcm_questions q  on q.id = ans.question_id
  join public.qcm_lessons l    on l.id = q.lesson_id
  join public.qcm_modules m    on m.id = l.module_id
  left join public.qcm_units u     on u.id = m.unit_id
  left join public.qcm_years y     on y.id = u.year_id
  left join public.qcm_faculties f on f.id = y.faculty_id
  where a.user_id = auth.uid()
    and a.status = 'submitted'
    and exists (
      select 1 from public.qcm_attempt_selected_options s
      where s.attempt_id = ans.attempt_id and s.question_id = ans.question_id
    )
  group by m.id, m.title, u.title, y.label, f.name
  order by count(*) desc
  limit 300;
$$;

-- ---------------------------------------------------------------------------
-- 3b. Most recent mistakes (latest answer per question was not fully correct)
-- ---------------------------------------------------------------------------
create or replace function public.qcm_analytics_mistakes(p_limit integer default 5)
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
  wrong as (select * from latest where not is_correct),
  top as (
    select * from wrong
    order by answered_at desc
    limit least(greatest(coalesce(p_limit, 5), 1), 20)
  )
  select jsonb_build_object(
    'total', (select count(*) from wrong),
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'question_id',   tp.question_id,
          'question_text', q.question_text,
          'answered_at',   tp.answered_at,
          'module_id',     m.id,
          'module_title',  m.title,
          'lesson_title',  l.title,
          'unit_title',    u.title,
          'year_label',    y.label,
          'faculty_name',  f.name,
          'selected', coalesce((
            select jsonb_agg(o.option_text order by o.sort_order)
            from public.qcm_attempt_selected_options s
            join public.qcm_options o on o.id = s.option_id
            where s.attempt_id = tp.attempt_id and s.question_id = tp.question_id
          ), '[]'::jsonb),
          'correct', coalesce((
            select jsonb_agg(o.option_text order by o.sort_order)
            from public.qcm_options o
            where o.question_id = tp.question_id and o.is_correct
          ), '[]'::jsonb)
        )
        order by tp.answered_at desc
      )
      from top tp
      join public.qcm_questions q on q.id = tp.question_id
      left join public.qcm_lessons l   on l.id = q.lesson_id
      left join public.qcm_modules m   on m.id = l.module_id
      left join public.qcm_units u     on u.id = m.unit_id
      left join public.qcm_years y     on y.id = u.year_id
      left join public.qcm_faculties f on f.id = y.faculty_id
    ), '[]'::jsonb)
  );
$$;

-- ---------------------------------------------------------------------------
-- 4. Who may call them: signed-in users only (not anonymous visitors).
-- ---------------------------------------------------------------------------
revoke all on function public.qcm_analytics_overview()          from public, anon;
revoke all on function public.qcm_analytics_daily(integer)      from public, anon;
revoke all on function public.qcm_analytics_modules()           from public, anon;
revoke all on function public.qcm_analytics_mistakes(integer)   from public, anon;

grant execute on function public.qcm_analytics_overview()        to authenticated;
grant execute on function public.qcm_analytics_daily(integer)    to authenticated;
grant execute on function public.qcm_analytics_modules()         to authenticated;
grant execute on function public.qcm_analytics_mistakes(integer) to authenticated;

notify pgrst, 'reload schema';

commit;
