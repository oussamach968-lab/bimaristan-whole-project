-- ============================================================================
-- 0037_exam_custom_questions.sql
-- Exam Blancs — let the admin WRITE their own questions inside an exam
-- (in addition to picking questions from the QCM bank).
--
-- Design:
--   * Own questions live ONLY inside their exam (exam_custom_questions /
--     exam_custom_options). They are NOT added to the practice QCM bank, so they
--     never show up in practice, analytics or the leaderboard.
--   * Admin-only tables (RLS + no client privileges for students). Students only
--     ever see the frozen copy made when they start the exam; correct answers
--     live only in exam_attempt_keys, as before.
--   * Fixed exam  : bank questions and own questions share one ordered list.
--   * Random exam : own questions are ALWAYS included (first), plus the random
--     draw of "question_count" bank questions on top.
--   * Locked once students have started (same rule as the other exam content).
--
-- Changes existing objects (by CREATE OR REPLACE): exam_publish_problem,
-- exam_student_view, exam_start, exam_admin_list, exam_admin_get, and
-- exam_admin_save (its question-list parameter becomes p_items jsonb).
-- Run AFTER 0035 and 0036. Safe to re-run THIS file. Do NOT re-run 0036 afterwards:
-- it would bring back the old exam_admin_save signature next to the new one.
--
-- ROLLBACK (only if no exam uses own questions yet; re-run the 0035/0036 versions
-- of the functions listed above afterwards):
--   drop table if exists public.exam_custom_options, public.exam_custom_questions;
--   drop function if exists public.exam_admin_save(uuid, jsonb, uuid[], jsonb, uuid[]);
--   drop function if exists public.exam_lock_custom_options();
-- ============================================================================

begin;

create table if not exists public.exam_custom_questions (
  id            uuid primary key default gen_random_uuid(),
  exam_id       uuid not null references public.exams (id) on delete cascade,
  sort_order    integer not null default 0,
  question_text text not null,
  explanation   text,
  created_at    timestamptz not null default now(),
  constraint exam_cq_text_ok check (char_length(btrim(question_text)) between 1 and 2000),
  constraint exam_cq_expl_ok check (explanation is null or char_length(explanation) <= 4000)
);
create index if not exists idx_exam_custom_questions_exam on public.exam_custom_questions (exam_id, sort_order);

create table if not exists public.exam_custom_options (
  id            uuid primary key default gen_random_uuid(),
  question_id   uuid not null references public.exam_custom_questions (id) on delete cascade,
  sort_order    integer not null default 0,
  option_text   text not null,
  is_correct    boolean not null default false,
  constraint exam_co_text_ok check (char_length(btrim(option_text)) between 1 and 500)
);
create index if not exists idx_exam_custom_options_q on public.exam_custom_options (question_id, sort_order);

-- Same lock as the other exam content: nothing changes once someone has started.
drop trigger if exists trg_exam_custom_questions_lock on public.exam_custom_questions;
create trigger trg_exam_custom_questions_lock before insert or update or delete on public.exam_custom_questions
  for each row execute function public.exam_lock_structure();

create or replace function public.exam_lock_custom_options()
returns trigger language plpgsql set search_path = public as $$
declare
  v_exam uuid;
begin
  if pg_trigger_depth() > 1 then
    return coalesce(new, old);
  end if;
  select c.exam_id into v_exam from public.exam_custom_questions c
   where c.id = coalesce(new.question_id, old.question_id);
  if v_exam is not null and exists (select 1 from public.exam_attempts a where a.exam_id = v_exam) then
    raise exception 'This exam already has attempts, so its questions are locked.'
      using errcode = 'check_violation';
  end if;
  return coalesce(new, old);
end;
$$;
drop trigger if exists trg_exam_custom_options_lock on public.exam_custom_options;
create trigger trg_exam_custom_options_lock before insert or update or delete on public.exam_custom_options
  for each row execute function public.exam_lock_custom_options();

alter table public.exam_custom_questions enable row level security;
alter table public.exam_custom_options   enable row level security;

drop policy if exists exam_cq_admin_all on public.exam_custom_questions;
create policy exam_cq_admin_all on public.exam_custom_questions
  for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
drop policy if exists exam_co_admin_all on public.exam_custom_options;
create policy exam_co_admin_all on public.exam_custom_options
  for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

revoke all on public.exam_custom_questions, public.exam_custom_options from anon, authenticated;
grant select, insert, update, delete on public.exam_custom_questions to authenticated;
grant select, insert, update, delete on public.exam_custom_options   to authenticated;


-- ---------------------------------------------------------------------------
-- Updated functions
-- ---------------------------------------------------------------------------

create or replace function public.exam_publish_problem(p_exam uuid, p_mode text, p_count integer)
returns text language plpgsql stable set search_path = public as $$
declare
  v_available integer;
begin
  if not exists (select 1 from public.exam_groups g where g.exam_id = p_exam) then
    return 'Choose at least one academic group before publishing.';
  end if;
  if p_mode = 'fixed' then
    if not exists (select 1 from public.exam_questions q where q.exam_id = p_exam)
       and not exists (select 1 from public.exam_custom_questions c where c.exam_id = p_exam) then
      return 'Add at least one question before publishing.';
    end if;
  else
    if p_count is null then
      return 'Set how many questions to draw before publishing.';
    end if;
    select count(*) into v_available
      from public.qcm_questions q
      join public.qcm_lessons l on l.id = q.lesson_id
      join public.exam_pool_modules pm on pm.module_id = l.module_id and pm.exam_id = p_exam
     where q.is_active;
    if v_available < p_count then
      return format('The chosen modules only have %s active questions; %s are needed.', v_available, p_count);
    end if;
  end if;
  return null;
end;
$$;

create or replace function public.exam_student_view(p_exam uuid, p_uid uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  e          public.exams%rowtype;
  v_used     integer;
  v_extra    integer;
  v_allowed  integer;
  v_active   uuid;
  v_phase    text;
  v_released boolean;
  v_atts     jsonb;
  v_qcount   integer;
begin
  select * into e from public.exams where id = p_exam;
  if not found then
    return null;
  end if;

  select count(*) into v_used from public.exam_attempts where exam_id = p_exam and user_id = p_uid;
  select coalesce(max(extra_attempts), 0) into v_extra
    from public.exam_retakes where exam_id = p_exam and user_id = p_uid;
  v_allowed := e.max_attempts + v_extra;
  select id into v_active from public.exam_attempts
   where exam_id = p_exam and user_id = p_uid and status = 'in_progress';

  v_phase := case
    when e.status in ('closed', 'archived') then 'closed'
    when e.starts_at is not null and e.starts_at > clock_timestamp() then 'upcoming'
    when e.ends_at   is not null and e.ends_at  <= clock_timestamp() then 'ended'
    else 'open' end;

  v_released := public.exam_released(p_exam);

  v_qcount := (select count(*) from public.exam_custom_questions where exam_id = p_exam)
              + case when e.selection_mode = 'random' then coalesce(e.question_count, 0)
                     else (select count(*) from public.exam_questions eq
                             join public.qcm_questions q on q.id = eq.question_id
                            where eq.exam_id = p_exam and q.is_active and public.exam_question_usable(q.id)) end;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', a.id,
           'attempt_no', a.attempt_no,
           'status', a.status,
           'started_at', a.started_at,
           'deadline_at', a.deadline_at,
           'submitted_at', a.submitted_at,
           'question_count', a.question_count,
           'score', case when v_released and a.status <> 'in_progress' then a.score end,
           'released', v_released
         ) order by a.attempt_no desc), '[]'::jsonb)
    into v_atts
    from public.exam_attempts a
   where a.exam_id = p_exam and a.user_id = p_uid;

  return jsonb_build_object(
    'id', e.id,
    'title', e.title,
    'description', e.description,
    'instructions', e.instructions,
    'status', e.status,
    'phase', v_phase,
    'duration_minutes', e.duration_minutes,
    'starts_at', e.starts_at,
    'ends_at', e.ends_at,
    'question_count', v_qcount,
    'allow_review', e.allow_review,
    'results_release', e.results_release,
    'has_password', e.password_hash is not null,
    'max_attempts', v_allowed,
    'attempts_used', v_used,
    'active_attempt_id', v_active,
    'can_start', (v_active is not null)
                 or (e.status = 'published' and v_phase = 'open' and v_used < v_allowed),
    'attempts', v_atts
  );
end;
$$;

create or replace function public.exam_start(p_exam_id uuid, p_password text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_uid      uuid := auth.uid();
  v_role     text;
  v_ustatus  text;
  v_py       uuid;
  e          public.exams%rowtype;
  v_active   uuid;
  v_used     integer;
  v_extra    integer;
  v_pw       public.exam_password_attempts%rowtype;
  v_fail     integer;
  v_qids     uuid[];
  v_attempt  uuid;
  v_no       integer;
  v_now      timestamptz;
begin
  if v_uid is null then
    return jsonb_build_object('status', 'unauthenticated');
  end if;

  -- One start at a time per student+exam (double clicks, two tabs).
  perform pg_advisory_xact_lock(hashtextextended('exam_start:' || p_exam_id::text || ':' || v_uid::text, 0));

  select u.role::text, u.status::text into v_role, v_ustatus from public.users u where u.id = v_uid;
  if v_role is distinct from 'student' or v_ustatus is distinct from 'active' then
    return jsonb_build_object('status', 'not_eligible');
  end if;

  select sp.program_year_id into v_py
    from public.student_profiles sp
   where sp.user_id = v_uid and sp.academic_completed_at is not null;
  if v_py is null then
    return jsonb_build_object('status', 'not_onboarded');
  end if;

  select * into e from public.exams where id = p_exam_id and status <> 'draft';
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  if not exists (select 1 from public.exam_groups g where g.exam_id = e.id and g.program_year_id = v_py) then
    return jsonb_build_object('status', 'not_eligible');
  end if;

  perform public.exam_expire_due(v_uid, p_exam_id);

  -- Resume a running attempt (no password needed again).
  select id into v_active from public.exam_attempts
   where exam_id = e.id and user_id = v_uid and status = 'in_progress';
  if v_active is not null then
    return jsonb_build_object('status', 'ok', 'attempt_id', v_active, 'resumed', true);
  end if;

  v_now := clock_timestamp();
  if e.status <> 'published' then
    return jsonb_build_object('status', 'not_available', 'reason', 'closed');
  end if;
  if e.starts_at is not null and e.starts_at > v_now then
    return jsonb_build_object('status', 'not_available', 'reason', 'not_open_yet', 'starts_at', e.starts_at);
  end if;
  if e.ends_at is not null and e.ends_at <= v_now then
    return jsonb_build_object('status', 'not_available', 'reason', 'ended');
  end if;

  select count(*) into v_used from public.exam_attempts where exam_id = e.id and user_id = v_uid;
  select coalesce(max(extra_attempts), 0) into v_extra
    from public.exam_retakes where exam_id = e.id and user_id = v_uid;
  if v_used >= e.max_attempts + v_extra then
    return jsonb_build_object('status', 'no_attempts_left');
  end if;

  -- Password
  if e.password_hash is not null then
    select * into v_pw from public.exam_password_attempts
     where exam_id = e.id and user_id = v_uid;
    if found and v_pw.locked_until is not null and v_pw.locked_until > v_now then
      return jsonb_build_object('status', 'locked',
        'retry_after_seconds', ceil(extract(epoch from (v_pw.locked_until - v_now)))::integer);
    end if;
    if p_password is null or btrim(p_password) = '' then
      return jsonb_build_object('status', 'password_required');
    end if;
    if crypt(p_password, e.password_hash) is distinct from e.password_hash then
      v_fail := (case when found and v_pw.locked_until is null then v_pw.failures else 0 end) + 1;
      if v_fail >= 5 then
        insert into public.exam_password_attempts as pa (exam_id, user_id, failures, locked_until, last_failure_at)
          values (e.id, v_uid, 0, v_now + interval '15 minutes', v_now)
          on conflict (exam_id, user_id) do update
            set failures = 0, locked_until = excluded.locked_until, last_failure_at = excluded.last_failure_at;
        return jsonb_build_object('status', 'locked', 'retry_after_seconds', 900);
      end if;
      insert into public.exam_password_attempts as pa (exam_id, user_id, failures, locked_until, last_failure_at)
        values (e.id, v_uid, v_fail, null, v_now)
        on conflict (exam_id, user_id) do update
          set failures = excluded.failures, locked_until = null, last_failure_at = excluded.last_failure_at;
      return jsonb_build_object('status', 'wrong_password', 'attempts_left', 5 - v_fail);
    end if;
    delete from public.exam_password_attempts where exam_id = e.id and user_id = v_uid;
  end if;

  -- Questions
  -- Fixed: bank questions and the admin's own questions, in the admin's order.
  -- Random: the admin's own questions first (always included), then the random draw.
  if e.selection_mode = 'fixed' then
    select array_agg(x.id order by x.so, x.id) into v_qids
      from (
        select q.id, eq.sort_order as so
          from public.exam_questions eq
          join public.qcm_questions q on q.id = eq.question_id
         where eq.exam_id = e.id and q.is_active and public.exam_question_usable(q.id)
        union all
        select c.id, c.sort_order
          from public.exam_custom_questions c
         where c.exam_id = e.id
      ) x;
  else
    select array_agg(x.id order by x.grp, x.so, x.rnd) into v_qids
      from (
        select c.id, 0 as grp, c.sort_order as so, 0::double precision as rnd
          from public.exam_custom_questions c
         where c.exam_id = e.id
        union all
        select y.id, 1, 0, y.rnd
          from (
            select q.id, random() as rnd
              from public.qcm_questions q
              join public.qcm_lessons l on l.id = q.lesson_id
              join public.exam_pool_modules pm on pm.module_id = l.module_id and pm.exam_id = e.id
             where q.is_active and public.exam_question_usable(q.id)
             order by random()
             limit coalesce(e.question_count, 0)
          ) y
      ) x;
  end if;
  if v_qids is null or cardinality(v_qids) = 0 then
    return jsonb_build_object('status', 'no_questions');
  end if;

  select coalesce(max(attempt_no), 0) + 1 into v_no
    from public.exam_attempts where exam_id = e.id and user_id = v_uid;

  v_now := clock_timestamp();
  insert into public.exam_attempts (exam_id, user_id, attempt_no, status, started_at, deadline_at, question_count)
  values (e.id, v_uid, v_no, 'in_progress', v_now, v_now + make_interval(mins => e.duration_minutes), cardinality(v_qids))
  returning id into v_attempt;

  insert into public.exam_attempt_questions
    (attempt_id, question_id, position, question_text, question_text_en, image_url,
     explanation, explanation_en, options, multiple)
  select v_attempt, q.id, t.pos::integer, coalesce(q.question_text, ''), q.question_text_en, q.image_url,
         q.explanation, q.explanation_en,
         (select jsonb_agg(jsonb_build_object('id', o.id, 'text', o.option_text, 'text_en', o.option_text_en)
                           order by o.sort_order, o.id)
            from public.qcm_options o where o.question_id = q.id),
         (select count(*) filter (where o.is_correct) > 1 from public.qcm_options o where o.question_id = q.id)
    from unnest(v_qids) with ordinality as t(qid, pos)
    join public.qcm_questions q on q.id = t.qid
  union all
  select v_attempt, c.id, t.pos::integer, c.question_text, null, null,
         c.explanation, null,
         (select jsonb_agg(jsonb_build_object('id', o.id, 'text', o.option_text, 'text_en', null)
                           order by o.sort_order, o.id)
            from public.exam_custom_options o where o.question_id = c.id),
         (select count(*) filter (where o.is_correct) > 1 from public.exam_custom_options o where o.question_id = c.id)
    from unnest(v_qids) with ordinality as t(qid, pos)
    join public.exam_custom_questions c on c.id = t.qid;

  insert into public.exam_attempt_keys (attempt_id, question_id, correct_option_ids)
  select v_attempt, o.question_id, array_agg(o.id order by o.id)
    from public.qcm_options o
   where o.question_id = any (v_qids) and o.is_correct
   group by o.question_id
  union all
  select v_attempt, o.question_id, array_agg(o.id order by o.id)
    from public.exam_custom_options o
   where o.question_id = any (v_qids) and o.is_correct
   group by o.question_id;

  return jsonb_build_object('status', 'ok', 'attempt_id', v_attempt, 'resumed', false);
end;
$$;

create or replace function public.exam_admin_list()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Only admins can manage exams.' using errcode = 'insufficient_privilege';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', e.id,
      'title', e.title,
      'status', e.status,
      'duration_minutes', e.duration_minutes,
      'starts_at', e.starts_at,
      'ends_at', e.ends_at,
      'selection_mode', e.selection_mode,
      'question_count', (select count(*) from public.exam_custom_questions c where c.exam_id = e.id)
                        + case when e.selection_mode = 'random' then coalesce(e.question_count, 0)
                               else (select count(*) from public.exam_questions q where q.exam_id = e.id) end,
      'has_password', e.password_hash is not null,
      'group_ids', (select coalesce(jsonb_agg(g.program_year_id), '[]'::jsonb) from public.exam_groups g where g.exam_id = e.id),
      'attempts', (select count(*) from public.exam_attempts a where a.exam_id = e.id),
      'participants', (select count(distinct a.user_id) from public.exam_attempts a where a.exam_id = e.id),
      'created_at', e.created_at
    ) order by e.created_at desc)
    from public.exams e
  ), '[]'::jsonb);
end;
$$;

create or replace function public.exam_admin_get(p_exam_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  e public.exams%rowtype;
begin
  if not public.is_super_admin() then
    raise exception 'Only admins can manage exams.' using errcode = 'insufficient_privilege';
  end if;
  select * into e from public.exams where id = p_exam_id;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  return jsonb_build_object(
    'status', 'ok',
    'exam', jsonb_build_object(
      'id', e.id, 'title', e.title, 'description', e.description, 'instructions', e.instructions,
      'status', e.status, 'duration_minutes', e.duration_minutes, 'starts_at', e.starts_at,
      'ends_at', e.ends_at, 'selection_mode', e.selection_mode, 'question_count', e.question_count,
      'allow_review', e.allow_review, 'results_release', e.results_release,
      'max_attempts', e.max_attempts, 'has_password', e.password_hash is not null
    ),
    'group_ids', (select coalesce(jsonb_agg(g.program_year_id), '[]'::jsonb) from public.exam_groups g where g.exam_id = e.id),
    'items', (
      select coalesce(jsonb_agg(z.item order by z.so, z.id), '[]'::jsonb)
        from (
          select q.id, eq.sort_order as so,
                 jsonb_build_object('kind', 'bank', 'id', q.id,
                   'text', left(coalesce(q.question_text, ''), 220),
                   'active', q.is_active, 'usable', public.exam_question_usable(q.id)) as item
            from public.exam_questions eq join public.qcm_questions q on q.id = eq.question_id
           where eq.exam_id = e.id
          union all
          select c.id, c.sort_order,
                 jsonb_build_object('kind', 'custom', 'id', c.id,
                   'text', c.question_text, 'explanation', coalesce(c.explanation, ''),
                   'options', (select coalesce(jsonb_agg(jsonb_build_object('text', o.option_text, 'correct', o.is_correct)
                                                          order by o.sort_order, o.id), '[]'::jsonb)
                                 from public.exam_custom_options o where o.question_id = c.id))
            from public.exam_custom_questions c
           where c.exam_id = e.id
        ) z),
    'modules', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', m.id,
               'title', coalesce(m.title, 'Module'),
               'active_questions', (select count(*) from public.qcm_questions qq
                                      join public.qcm_lessons l on l.id = qq.lesson_id
                                     where l.module_id = m.id and qq.is_active)
             ) order by m.title), '[]'::jsonb)
        from public.exam_pool_modules pm join public.qcm_modules m on m.id = pm.module_id
       where pm.exam_id = e.id),
    'attempts_count', (select count(*) from public.exam_attempts a where a.exam_id = e.id)
  );
end;
$$;


-- exam_admin_save changes shape: the question list is now ONE ordered jsonb list.
drop function if exists public.exam_admin_save(uuid, jsonb, uuid[], uuid[], uuid[]);

create or replace function public.exam_admin_save(
  p_id         uuid,
  p_fields     jsonb,
  p_groups     uuid[] default null,
  p_items      jsonb  default null,
  p_modules    uuid[] default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_id      uuid := p_id;
  e         public.exams%rowtype;
  v_problem text;
  v_con     text;
  it        jsonb;
  v_ord     integer;
  v_cid     uuid;
  v_oi      integer;
  v_opt     jsonb;
  v_ntext   text;
  v_nopt    integer;
  v_ncorr   integer;
begin
  if not public.is_super_admin() then
    raise exception 'Only admins can manage exams.' using errcode = 'insufficient_privilege';
  end if;

  begin
    if v_id is null then
      insert into public.exams (title, description, instructions, duration_minutes, starts_at, ends_at,
                                selection_mode, question_count, allow_review, results_release,
                                max_attempts, created_by)
      values (
        btrim(coalesce(p_fields ->> 'title', '')),
        nullif(btrim(coalesce(p_fields ->> 'description', '')), ''),
        nullif(btrim(coalesce(p_fields ->> 'instructions', '')), ''),
        coalesce((p_fields ->> 'duration_minutes')::integer, 60),
        nullif(p_fields ->> 'starts_at', '')::timestamptz,
        nullif(p_fields ->> 'ends_at', '')::timestamptz,
        coalesce(nullif(p_fields ->> 'selection_mode', ''), 'fixed'),
        nullif(p_fields ->> 'question_count', '')::integer,
        coalesce((p_fields ->> 'allow_review')::boolean, true),
        coalesce(nullif(p_fields ->> 'results_release', ''), 'immediately'),
        coalesce((p_fields ->> 'max_attempts')::integer, 1),
        auth.uid()
      )
      returning id into v_id;
    else
      update public.exams x set
        title            = btrim(coalesce(p_fields ->> 'title', x.title)),
        description      = case when p_fields ? 'description'  then nullif(btrim(p_fields ->> 'description'), '')  else x.description  end,
        instructions     = case when p_fields ? 'instructions' then nullif(btrim(p_fields ->> 'instructions'), '') else x.instructions end,
        duration_minutes = coalesce((p_fields ->> 'duration_minutes')::integer, x.duration_minutes),
        starts_at        = case when p_fields ? 'starts_at' then nullif(p_fields ->> 'starts_at', '')::timestamptz else x.starts_at end,
        ends_at          = case when p_fields ? 'ends_at'   then nullif(p_fields ->> 'ends_at', '')::timestamptz   else x.ends_at   end,
        selection_mode   = coalesce(nullif(p_fields ->> 'selection_mode', ''), x.selection_mode),
        question_count   = case when p_fields ? 'question_count' then nullif(p_fields ->> 'question_count', '')::integer else x.question_count end,
        allow_review     = coalesce((p_fields ->> 'allow_review')::boolean, x.allow_review),
        results_release  = coalesce(nullif(p_fields ->> 'results_release', ''), x.results_release),
        max_attempts     = coalesce((p_fields ->> 'max_attempts')::integer, x.max_attempts)
      where x.id = v_id;
      if not found then
        return jsonb_build_object('status', 'not_found');
      end if;
    end if;

    if p_groups is not null then
      delete from public.exam_groups where exam_id = v_id;
      insert into public.exam_groups (exam_id, program_year_id)
      select v_id, g from (select distinct unnest(p_groups) as g) s;
    end if;
    -- p_items = the ordered question list: bank questions ("kind":"bank") and the
    -- admin's own questions ("kind":"custom"). Replaces both lists when given.
    if p_items is not null then
      if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 500 then
        raise exception 'The question list is not valid.' using errcode = 'check_violation';
      end if;
      delete from public.exam_questions where exam_id = v_id;
      delete from public.exam_custom_questions where exam_id = v_id;
      v_ord := 0;
      for it in select value from jsonb_array_elements(p_items) loop
        v_ord := v_ord + 1;
        if it ->> 'kind' = 'bank' then
          insert into public.exam_questions (exam_id, question_id, sort_order)
          values (v_id, (it ->> 'id')::uuid, v_ord)
          on conflict (exam_id, question_id) do nothing;
        elsif it ->> 'kind' = 'custom' then
          v_ntext := btrim(coalesce(it ->> 'text', ''));
          if v_ntext = '' or char_length(v_ntext) > 2000 then
            raise exception 'Your question % needs text (up to 2000 characters).', v_ord using errcode = 'check_violation';
          end if;
          if char_length(coalesce(it ->> 'explanation', '')) > 4000 then
            raise exception 'The explanation of your question % is too long (4000 characters max).', v_ord using errcode = 'check_violation';
          end if;
          if jsonb_typeof(it -> 'options') is distinct from 'array' then
            raise exception 'Your question % needs answer options.', v_ord using errcode = 'check_violation';
          end if;
          select count(*) filter (where btrim(coalesce(o ->> 'text', '')) <> ''),
                 count(*) filter (where btrim(coalesce(o ->> 'text', '')) <> '' and (o ->> 'correct')::boolean is true)
            into v_nopt, v_ncorr
            from jsonb_array_elements(it -> 'options') o;
          if v_nopt < 2 or v_nopt > 8 then
            raise exception 'Your question % needs between 2 and 8 answer options.', v_ord using errcode = 'check_violation';
          end if;
          if v_ncorr < 1 then
            raise exception 'Your question % needs at least one correct answer.', v_ord using errcode = 'check_violation';
          end if;
          insert into public.exam_custom_questions (exam_id, sort_order, question_text, explanation)
          values (v_id, v_ord, v_ntext, nullif(btrim(coalesce(it ->> 'explanation', '')), ''))
          returning id into v_cid;
          v_oi := 0;
          for v_opt in select value from jsonb_array_elements(it -> 'options') loop
            if btrim(coalesce(v_opt ->> 'text', '')) <> '' then
              if char_length(btrim(v_opt ->> 'text')) > 500 then
                raise exception 'An answer option of your question % is too long (500 characters max).', v_ord using errcode = 'check_violation';
              end if;
              v_oi := v_oi + 1;
              insert into public.exam_custom_options (question_id, sort_order, option_text, is_correct)
              values (v_cid, v_oi, btrim(v_opt ->> 'text'), coalesce((v_opt ->> 'correct')::boolean, false));
            end if;
          end loop;
        else
          raise exception 'The question list is not valid.' using errcode = 'check_violation';
        end if;
      end loop;
    end if;
    if p_modules is not null then
      delete from public.exam_pool_modules where exam_id = v_id;
      insert into public.exam_pool_modules (exam_id, module_id)
      select v_id, m from (select distinct unnest(p_modules) as m) s;
    end if;

    -- A published exam must stay publishable after the edit.
    select * into e from public.exams where id = v_id;
    if e.status = 'published' then
      v_problem := public.exam_publish_problem(v_id, e.selection_mode, e.question_count);
      if v_problem is not null then
        raise exception '%', v_problem using errcode = 'check_violation';
      end if;
    end if;
  exception
    when check_violation then
      get stacked diagnostics v_con = constraint_name;
      return jsonb_build_object('status', 'invalid', 'message', case v_con
        when 'exams_title_ok'    then 'Enter a title (up to 200 characters).'
        when 'exams_duration_ok' then 'Duration must be between 1 and 600 minutes.'
        when 'exams_window_ok'   then 'The closing date must be after the opening date.'
        when 'exams_count_ok'    then 'The number of questions must be between 1 and 300.'
        when 'exams_attempts_ok' then 'Attempts per student must be between 1 and 10.'
        when 'exams_mode_ok'     then 'Choose fixed or random questions.'
        when 'exams_release_ok'  then 'Choose when results are shown.'
        else sqlerrm end);
    when foreign_key_violation then
      return jsonb_build_object('status', 'invalid',
        'message', 'One of the chosen groups, questions or modules no longer exists.');
    when invalid_text_representation or datetime_field_overflow or invalid_datetime_format or numeric_value_out_of_range then
      return jsonb_build_object('status', 'invalid', 'message', 'Some values are not valid.');
  end;

  return jsonb_build_object('status', 'ok', 'id', v_id);
end;
$$;

-- Privileges for the (re)created functions (same as 0036)
revoke all on function public.exam_student_view(uuid, uuid)  from public, anon, authenticated;
revoke all on function public.exam_start(uuid, text)         from public, anon;
revoke all on function public.exam_admin_list()              from public, anon;
revoke all on function public.exam_admin_get(uuid)           from public, anon;
revoke all on function public.exam_admin_save(uuid, jsonb, uuid[], jsonb, uuid[]) from public, anon;
grant execute on function public.exam_start(uuid, text)      to authenticated;
grant execute on function public.exam_admin_list()           to authenticated;
grant execute on function public.exam_admin_get(uuid)        to authenticated;
grant execute on function public.exam_admin_save(uuid, jsonb, uuid[], jsonb, uuid[]) to authenticated;

notify pgrst, 'reload schema';

commit;
