-- ============================================================================
-- 0041_course_progress.sql
-- Real course progress: which lessons a student has completed, and favorites.
--
-- ADDITIVE ONLY. Creates 2 new tables and 2 functions. It does not change any
-- existing table (courses, course_sections, course_lessons, enrollments, ...).
-- Safe to re-run. Needs the existing tables: users, courses, course_sections,
-- course_lessons, enrollments.
--
--   course_lesson_progress   one row per (student, completed lesson)
--   course_favorites         a student's favorite courses
--
-- WHO CAN TOUCH WHAT
--   * A student can READ only their own progress and favorites.
--   * Progress is WRITTEN only through course_mark_lesson(), which checks that
--     the student has an active, non-expired enrollment in that lesson's
--     course. Direct inserts/updates/deletes on the progress table are blocked.
--   * Favorites: a student can add or remove their own, only for courses they
--     are actively enrolled in.
--   * course_progress_summary() returns, for the signed-in student only, one
--     row per enrolled course: total / completed lessons, last activity, the
--     next lesson to do, and whether it is a favorite. It never returns lesson
--     content links.
--
-- A course is "completed" when every lesson is completed (and it has lessons).
-- Progress is stored per lesson, so adding lessons later lowers the percentage
-- honestly instead of keeping a stale 100%.
--
-- ROLLBACK (removes the feature only):
--   drop function if exists public.course_progress_summary();
--   drop function if exists public.course_mark_lesson(uuid, boolean);
--   drop table if exists public.course_favorites, public.course_lesson_progress cascade;
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Completed lessons
-- ---------------------------------------------------------------------------
create table if not exists public.course_lesson_progress (
  user_id      uuid not null references public.users (id) on delete cascade,
  lesson_id    uuid not null references public.course_lessons (id) on delete cascade,
  course_id    uuid not null references public.courses (id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create index if not exists idx_course_lesson_progress_course
  on public.course_lesson_progress (user_id, course_id);

alter table public.course_lesson_progress enable row level security;

drop policy if exists "course_progress_select_own" on public.course_lesson_progress;
create policy "course_progress_select_own" on public.course_lesson_progress
  for select using (user_id = auth.uid());

-- No insert / update / delete policy on purpose: writes go through
-- course_mark_lesson() below. Also remove the table-level write rights.
revoke insert, update, delete on table public.course_lesson_progress from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Favorites
-- ---------------------------------------------------------------------------
create table if not exists public.course_favorites (
  user_id    uuid not null references public.users (id) on delete cascade,
  course_id  uuid not null references public.courses (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, course_id)
);

alter table public.course_favorites enable row level security;

drop policy if exists "course_favorites_select_own" on public.course_favorites;
create policy "course_favorites_select_own" on public.course_favorites
  for select using (user_id = auth.uid());

drop policy if exists "course_favorites_insert_own" on public.course_favorites;
create policy "course_favorites_insert_own" on public.course_favorites
  for insert with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.enrollments e
      where e.student_id = auth.uid()
        and e.course_id = course_favorites.course_id
        and e.status = 'active'
        and (e.expires_at is null or e.expires_at > now())
    )
  );

drop policy if exists "course_favorites_delete_own" on public.course_favorites;
create policy "course_favorites_delete_own" on public.course_favorites
  for delete using (user_id = auth.uid());

revoke update on table public.course_favorites from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Mark a lesson completed / not completed
-- ---------------------------------------------------------------------------
create or replace function public.course_mark_lesson(p_lesson uuid, p_done boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course uuid;
  v_total  integer;
  v_done   integer;
begin
  if auth.uid() is null then
    raise exception 'not_signed_in' using errcode = '28000';
  end if;

  select s.course_id into v_course
    from public.course_lessons l
    join public.course_sections s on s.id = l.section_id
   where l.id = p_lesson;

  if v_course is null then
    raise exception 'lesson_not_found' using errcode = 'P0002';
  end if;

  if not exists (
    select 1 from public.enrollments e
     where e.student_id = auth.uid()
       and e.course_id  = v_course
       and e.status = 'active'
       and (e.expires_at is null or e.expires_at > now())
  ) then
    raise exception 'not_enrolled' using errcode = '42501';
  end if;

  if coalesce(p_done, true) then
    insert into public.course_lesson_progress (user_id, lesson_id, course_id)
    values (auth.uid(), p_lesson, v_course)
    on conflict (user_id, lesson_id) do nothing;
  else
    delete from public.course_lesson_progress
     where user_id = auth.uid() and lesson_id = p_lesson;
  end if;

  select count(*) into v_total
    from public.course_lessons l
    join public.course_sections s on s.id = l.section_id
   where s.course_id = v_course;

  select count(*) into v_done
    from public.course_lesson_progress p
    join public.course_lessons l on l.id = p.lesson_id
   where p.user_id = auth.uid() and p.course_id = v_course;

  return jsonb_build_object(
    'course_id', v_course,
    'completed', v_done,
    'total',     v_total,
    'percent',   case when v_total > 0 then round(100.0 * v_done / v_total) else 0 end
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. One row per enrolled course: totals, last activity, next lesson, favorite
-- ---------------------------------------------------------------------------
create or replace function public.course_progress_summary()
returns table (
  course_id          uuid,
  total_lessons      integer,
  completed_lessons  integer,
  last_activity      timestamptz,
  next_lesson_id     uuid,
  next_lesson_title  text,
  is_favorite        boolean
)
language sql
stable
security definer
set search_path = public
as $$
  with enr as (
    select distinct e.course_id
      from public.enrollments e
     where e.student_id = auth.uid()
       and e.status = 'active'
       and (e.expires_at is null or e.expires_at > now())
  ),
  ls as (
    select s.course_id, s.id as section_id, s.sort_order as s_order,
           l.id as lesson_id, l.title, l.sort_order as l_order
      from public.course_lessons l
      join public.course_sections s on s.id = l.section_id
     where s.course_id in (select course_id from enr)
  ),
  done as (
    select p.lesson_id, p.completed_at
      from public.course_lesson_progress p
     where p.user_id = auth.uid()
  )
  select e.course_id,
         (select count(*)::int from ls where ls.course_id = e.course_id),
         (select count(*)::int from ls join done d on d.lesson_id = ls.lesson_id where ls.course_id = e.course_id),
         (select max(d.completed_at) from ls join done d on d.lesson_id = ls.lesson_id where ls.course_id = e.course_id),
         nxt.lesson_id,
         nxt.title,
         exists (select 1 from public.course_favorites f where f.user_id = auth.uid() and f.course_id = e.course_id)
    from enr e
    left join lateral (
      select ls.lesson_id, ls.title
        from ls
       where ls.course_id = e.course_id
         and not exists (select 1 from done d where d.lesson_id = ls.lesson_id)
       order by coalesce(ls.s_order, 0), ls.section_id, coalesce(ls.l_order, 0), ls.lesson_id
       limit 1
    ) nxt on true;
$$;

revoke all on function public.course_mark_lesson(uuid, boolean) from public, anon;
revoke all on function public.course_progress_summary()         from public, anon;
grant execute on function public.course_mark_lesson(uuid, boolean) to authenticated;
grant execute on function public.course_progress_summary()         to authenticated;

notify pgrst, 'reload schema';

commit;
