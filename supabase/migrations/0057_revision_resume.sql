-- 0057: Smart revision for MCQs + resume an unfinished MCQ session.
--
-- Smart revision (nothing new is stored: it is worked out from the answers the
-- student already submitted). A question enters revision the first time the
-- student gets it wrong (or only half right). It then comes back:
--   still wrong / never right since ...... the next day
--   right once since the last mistake .... 3 days later
--   right twice .......................... 7 days later
--   right 3 times ........................ 21 days later
--   right 4 times in a row ............... "mastered" (leaves the revision)
-- Only questions of the faculty + year the student is subscribed to are offered.
--
-- Resume: one saved unfinished session per student (qcm_session_drafts), written
-- by the app while the student answers and deleted when the session is submitted.
--
-- Nothing existing is changed. Safe to run more than once.
--
-- Rollback (only if needed):
--   drop function if exists public.qcm_revision_queue(int);
--   drop function if exists public.qcm_accessible_questions(uuid[]);
--   drop table if exists public.qcm_session_drafts;

create table if not exists public.qcm_session_drafts (
  user_id      uuid primary key references public.users (id) on delete cascade,
  title        text not null default 'Practice session',
  query        text not null default '',
  mode         text not null default 'exam' check (mode in ('exam', 'basic')),
  question_ids uuid[] not null,
  state        jsonb not null default '{}'::jsonb,
  answered     int not null default 0,
  total        int not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
alter table public.qcm_session_drafts enable row level security;
revoke all on public.qcm_session_drafts from public, anon, authenticated;

-- Questions (active) the signed-in student may practise: staff see everything,
-- students only their subscribed faculty + year. Keeps the given order.
create or replace function public.qcm_accessible_questions(p_ids uuid[])
returns uuid[]
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_role text;
  out_ids uuid[];
begin
  if uid is null or p_ids is null then return '{}'::uuid[]; end if;
  select u.role::text into v_role from public.users u where u.id = uid;
  select coalesce(array_agg(x.id order by x.ord), '{}'::uuid[]) into out_ids
    from unnest(p_ids) with ordinality as x(id, ord)
    join public.qcm_questions q on q.id = x.id and q.is_active
    left join public.qcm_lessons l on l.id = q.lesson_id
    left join public.qcm_modules m on m.id = coalesce(l.module_id, q.module_id)
    left join public.qcm_units un on un.id = m.unit_id
    left join public.qcm_years y on y.id = un.year_id
   where v_role in ('super_admin', 'admin', 'mod')
      or exists (
        select 1 from public.qcm_subscriptions s
         where s.user_id = uid and s.status::text = 'active' and s.expires_at > now()
           and s.faculty_id = y.faculty_id and s.year_id = y.id
      );
  return out_ids;
end;
$$;
revoke all on function public.qcm_accessible_questions(uuid[]) from public, anon;
grant execute on function public.qcm_accessible_questions(uuid[]) to authenticated;

-- The signed-in student's revision: how many are due now, in the queue, mastered,
-- when the next one comes back, and the ids due now (oldest first).
create or replace function public.qcm_revision_queue(p_limit int default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  r jsonb;
begin
  if uid is null then
    return jsonb_build_object('due', 0, 'queue', 0, 'mastered', 0, 'next_due', null, 'ids', '[]'::jsonb);
  end if;

  with ans as (
    select a.question_id,
           coalesce(a.answered_at, t.submitted_at, t.started_at) as at,
           coalesce(a.is_correct, false) as ok
      from public.qcm_attempt_answers a
      join public.qcm_attempts t on t.id = a.attempt_id
     where t.user_id = uid and t.status::text = 'submitted'
  ),
  per_q as (
    select question_id,
           max(at) filter (where not ok) as last_wrong,
           max(at) as last_at
      from ans
     group by question_id
  ),
  streaks as (
    select p.question_id, p.last_at,
           (select count(*) from ans a2
             where a2.question_id = p.question_id and a2.ok and a2.at > p.last_wrong)::int as streak
      from per_q p
     where p.last_wrong is not null
  ),
  sched as (
    select s.*,
           s.last_at + case s.streak
                         when 0 then interval '1 day'
                         when 1 then interval '3 days'
                         when 2 then interval '7 days'
                         else interval '21 days'
                       end as due_at
      from streaks s
  ),
  allowed as (
    select sc.*
      from sched sc
      join public.qcm_questions q on q.id = sc.question_id and q.is_active
      left join public.qcm_lessons l on l.id = q.lesson_id
      join public.qcm_modules m on m.id = coalesce(l.module_id, q.module_id)
      join public.qcm_units un on un.id = m.unit_id
      join public.qcm_years y on y.id = un.year_id
     where exists (
       select 1 from public.qcm_subscriptions s
        where s.user_id = uid and s.status::text = 'active' and s.expires_at > now()
          and s.faculty_id = y.faculty_id and s.year_id = y.id
     )
  )
  select jsonb_build_object(
           'due', count(*) filter (where streak < 4 and due_at <= now()),
           'queue', count(*) filter (where streak < 4),
           'mastered', count(*) filter (where streak >= 4),
           'next_due', min(due_at) filter (where streak < 4 and due_at > now()),
           'ids', coalesce((
             select jsonb_agg(z.question_id order by z.due_at)
               from (select a.question_id, a.due_at from allowed a
                      where a.streak < 4 and a.due_at <= now()
                      order by a.due_at
                      limit greatest(1, least(coalesce(p_limit, 50), 200))) z
           ), '[]'::jsonb)
         )
    into r
    from allowed;
  return r;
end;
$$;
revoke all on function public.qcm_revision_queue(int) from public, anon;
grant execute on function public.qcm_revision_queue(int) to authenticated;
