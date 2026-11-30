-- 0052: pick exam years and ordinary / rattrapage when starting a QCM session.
-- Safe to run more than once. Read-only: changes no data and no table.
-- Both functions run as the signed-in student, so row-level security still
-- decides which questions they can see (same rule as 0049).
--
-- * qcm_exam_years(year): the exam years that exist in the question bank
--   (newest first), so the page only offers real years.
-- * qcm_lesson_counts(year, years, session): how many questions each lesson
--   has once the chosen years / session type are applied.
--
-- The site still works without this file: the filter box is simply not shown.
--
-- Rollback (only if ever needed):
--   drop function if exists public.qcm_exam_years(uuid);
--   drop function if exists public.qcm_lesson_counts(uuid, text[], text);

create or replace function public.qcm_exam_years(p_year_id uuid default null)
returns text[]
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(array_agg(t.y order by t.n desc nulls last, t.y desc), '{}'::text[])
  from (
    select q.exam_year::text as y,
           max(nullif(substring(q.exam_year::text from '^\d+'), '')::int) as n
    from public.qcm_questions q
    join public.qcm_lessons l on l.id = q.lesson_id and l.is_active
    join public.qcm_modules m on m.id = l.module_id and m.is_active
    join public.qcm_units u on u.id = m.unit_id and u.is_active
    where q.is_active
      and q.exam_year is not null and btrim(q.exam_year::text) <> ''
      and (p_year_id is null or u.year_id = p_year_id)
    group by q.exam_year::text
  ) t
$$;

create or replace function public.qcm_lesson_counts(
  p_year_id uuid default null,
  p_years text[] default null,
  p_session text default null
)
returns table (lesson_id uuid, n int)
language sql
stable
security invoker
set search_path = public
as $$
  select q.lesson_id, count(*)::int
  from public.qcm_questions q
  join public.qcm_lessons l on l.id = q.lesson_id and l.is_active
  join public.qcm_modules m on m.id = l.module_id and m.is_active
  join public.qcm_units u on u.id = m.unit_id and u.is_active
  where q.is_active
    and (p_year_id is null or u.year_id = p_year_id)
    and (p_years is null or cardinality(p_years) = 0 or q.exam_year::text = any (p_years))
    and (p_session is null or p_session not in ('regular', 'rattrapage') or q.session_type::text = p_session)
  group by q.lesson_id
$$;

grant execute on function public.qcm_exam_years(uuid) to authenticated;
grant execute on function public.qcm_lesson_counts(uuid, text[], text) to authenticated;
