-- ============================================================================
-- 0071_mistakes_delete.sql
-- Students can remove questions from their Mistakes notebook (one, or all).
--
-- Their answers, stats, results and leaderboard are NOT touched: removing only
-- hides the question from the notebook. If the student answers it wrong again
-- later, it comes back (it is a new mistake).
--
-- New: table qcm_mistake_dismissals, functions qcm_mistake_dismiss and
-- qcm_mistakes_dismiss_all. Updated: qcm_mistakes_list (notebook) and
-- qcm_analytics_mistakes (dashboard card) skip removed questions, so both
-- still agree. Safe to re-run.
-- ============================================================================

begin;

create table if not exists public.qcm_mistake_dismissals (
  user_id      uuid not null references public.users(id) on delete cascade,
  question_id  uuid not null references public.qcm_questions(id) on delete cascade,
  dismissed_at timestamptz not null default now(),
  primary key (user_id, question_id)
);
alter table public.qcm_mistake_dismissals enable row level security;
-- No policies: only the functions below (bound to auth.uid()) read or write it.
revoke all on public.qcm_mistake_dismissals from anon, authenticated;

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

      and not exists (
        select 1 from public.qcm_mistake_dismissals d
        where d.user_id = auth.uid() and d.question_id = l.question_id
          and d.dismissed_at >= l.answered_at
      )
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
  wrong as (
    select l.* from latest l
    where not l.is_correct
      and not exists (
        select 1 from public.qcm_mistake_dismissals d
        where d.user_id = auth.uid() and d.question_id = l.question_id
          and d.dismissed_at >= l.answered_at
      )
  ),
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
revoke all on function public.qcm_analytics_mistakes(integer) from public, anon;
grant execute on function public.qcm_analytics_mistakes(integer) to authenticated;

-- Remove one question from my notebook.
create or replace function public.qcm_mistake_dismiss(p_question uuid)
returns void
language sql
volatile
security definer
set search_path = public
as $$
  insert into public.qcm_mistake_dismissals(user_id, question_id, dismissed_at)
  select auth.uid(), p_question, now()
  where auth.uid() is not null
    and exists (select 1 from public.qcm_questions where id = p_question)
  on conflict (user_id, question_id) do update set dismissed_at = excluded.dismissed_at;
$$;

-- Remove all my mistakes (or only those of one module). Returns how many.
create or replace function public.qcm_mistakes_dismiss_all(p_module uuid default null)
returns integer
language plpgsql
volatile
security definer
set search_path = public
as $$
declare n integer;
begin
  if auth.uid() is null then return 0; end if;
  with latest as (
    select distinct on (ans.question_id) ans.question_id, ans.is_correct
    from public.qcm_attempt_answers ans
    join public.qcm_attempts a on a.id = ans.attempt_id
    where a.user_id = auth.uid() and a.status = 'submitted'
    order by ans.question_id, coalesce(ans.answered_at, a.submitted_at) desc, ans.attempt_id desc
  ), picked as (
    select l.question_id
    from latest l
    join public.qcm_questions q on q.id = l.question_id
    left join public.qcm_lessons ls on ls.id = q.lesson_id
    where not l.is_correct
      and (p_module is null or ls.module_id = p_module)
  ), ins as (
    insert into public.qcm_mistake_dismissals(user_id, question_id, dismissed_at)
    select auth.uid(), question_id, now() from picked
    on conflict (user_id, question_id) do update set dismissed_at = excluded.dismissed_at
    returning 1
  )
  select count(*) into n from ins;
  return n;
end;
$$;

revoke all on function public.qcm_mistake_dismiss(uuid) from public, anon;
grant execute on function public.qcm_mistake_dismiss(uuid) to authenticated;
revoke all on function public.qcm_mistakes_dismiss_all(uuid) from public, anon;
grant execute on function public.qcm_mistakes_dismiss_all(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
