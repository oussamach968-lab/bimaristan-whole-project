-- ============================================================================
-- 0036_exam_functions.sql
-- Feature 4 (Exam Blancs) — the server-side rules: start, timer, autosave,
-- submit, scoring, results/review, password lock-out, admin tools.
--
-- ADDITIVE ONLY: new functions. Nothing existing is rewritten. Run AFTER 0035.
--
-- THE IMPORTANT PROMISES (all enforced here, not in the browser):
--   * The SERVER clock sets started_at and deadline_at when the student starts.
--     The browser only displays the countdown it is told.
--   * Answers are accepted only before deadline + 5 seconds (grace for requests
--     already in flight). After that the attempt is closed as "expired" and
--     scored from what was saved. Expiry is applied lazily (the next time
--     anyone looks), so no scheduled job is needed.
--   * Submitting twice, or racing the deadline, is safe: the attempt row is
--     locked and finalized exactly once.
--   * Students never receive correct answers while taking the exam. Correct
--     answers / explanations are returned only by exam_result(), only when the
--     exam allows review AND results are released.
--   * Everything is bound to the logged-in user (auth.uid()); there is no
--     "user id" parameter a browser could forge.
--   * Wrong passwords: 5 failures lock that student out of that exam for 15
--     minutes. The password is stored only as a bcrypt hash.
--
-- SCORING (same convention as ordinary practice QCM):
--   per question = (right options picked - wrong options picked) / number of
--   right options, limited to 0..1.  score = average x 100.  No negative marking.
--   "Fully correct" = picked exactly the right options. "Unanswered" = nothing picked.
--
-- ROLLBACK:
--   drop function if exists public.exam_admin_get(uuid), public.exam_admin_list(),
--     public.exam_admin_save(uuid, jsonb, uuid[], uuid[], uuid[]), public.exam_admin_results(uuid), public.exam_allow_retake(uuid, uuid),
--     public.exam_set_password(uuid, text), public.exam_result(uuid), public.exam_submit(uuid),
--     public.exam_save_answer(uuid, uuid, uuid[]), public.exam_attempt_state(uuid),
--     public.exam_start(uuid, text), public.exam_get(uuid), public.exam_list(),
--     public.exam_student_view(uuid, uuid), public.exam_released(uuid),
--     public.exam_expire_due(uuid, uuid), public.exam_finalize(uuid, text),
--     public.exam_question_usable(uuid);
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- Internal helpers (not callable by any client role)
-- ---------------------------------------------------------------------------

-- A question can be used in an exam only if it has >= 2 options and >= 1 right one.
create or replace function public.exam_question_usable(p_question uuid)
returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $$
  select (select count(*) from public.qcm_options o where o.question_id = p_question) >= 2
     and exists (select 1 from public.qcm_options o where o.question_id = p_question and o.is_correct);
$$;

-- Score + close an attempt. Idempotent: does nothing if already finished.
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
         coalesce(sum(greatest(0::numeric, least(1::numeric, (cp - wp)::numeric / nullif(tc, 0)))), 0),
         count(*) filter (where n_picked > 0 and cp = tc and wp = 0),
         count(*) filter (where n_picked = 0)
    into v_total, v_sum, v_ok, v_none
    from calc;

  update public.exam_attempts
     set status           = p_status,
         submitted_at     = case when p_status = 'submitted'
                                 then least(clock_timestamp(), a.deadline_at)
                                 else a.deadline_at end,
         score            = case when v_total > 0 then round(v_sum / v_total * 100, 1) else 0 end,
         correct_count    = v_ok,
         unanswered_count = v_none,
         incorrect_count  = greatest(v_total - v_ok - v_none, 0)
   where id = p_attempt;
end;
$$;

-- Close every attempt whose deadline (+5 s grace) has passed.
create or replace function public.exam_expire_due(p_user uuid, p_exam uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  r record;
begin
  for r in
    select a.id
      from public.exam_attempts a
     where a.status = 'in_progress'
       and a.deadline_at + interval '5 seconds' < clock_timestamp()
       and (p_user is null or a.user_id = p_user)
       and (p_exam is null or a.exam_id = p_exam)
  loop
    perform public.exam_finalize(r.id, 'expired');
  end loop;
end;
$$;

-- Are results/review visible to students for this exam right now?
create or replace function public.exam_released(p_exam uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  e public.exams%rowtype;
begin
  select * into e from public.exams where id = p_exam;
  if not found then
    return false;
  end if;
  if e.results_release = 'immediately' then
    return true;
  end if;
  -- "after close": the exam is closed/archived, or its window has ended and the
  -- last possible attempt has run out; and nobody is still sitting it.
  if not (
       e.status in ('closed', 'archived')
    or (e.ends_at is not null
        and clock_timestamp() > e.ends_at + make_interval(mins => e.duration_minutes) + interval '10 seconds')
  ) then
    return false;
  end if;
  return not exists (
    select 1 from public.exam_attempts a
     where a.exam_id = p_exam
       and a.status = 'in_progress'
       and a.deadline_at + interval '5 seconds' > clock_timestamp()
  );
end;
$$;

-- What a student may know about one exam (no questions, no answers).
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

  v_qcount := case when e.selection_mode = 'random' then e.question_count
                   else (select count(*) from public.exam_questions where exam_id = p_exam) end;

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

-- ---------------------------------------------------------------------------
-- Student functions
-- ---------------------------------------------------------------------------

create or replace function public.exam_list()
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_uid  uuid := auth.uid();
  v_py   uuid;
  v_list jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('status', 'unauthenticated');
  end if;
  select sp.program_year_id into v_py
    from public.student_profiles sp
   where sp.user_id = v_uid and sp.academic_completed_at is not null;
  if v_py is null then
    return jsonb_build_object('status', 'not_onboarded');
  end if;

  perform public.exam_expire_due(v_uid, null);

  select coalesce(jsonb_agg(public.exam_student_view(e.id, v_uid)
                            order by coalesce(e.starts_at, e.published_at, e.created_at) desc), '[]'::jsonb)
    into v_list
    from public.exams e
   where e.status <> 'draft'
     and (
       (e.status = 'published'
        and exists (select 1 from public.exam_groups g where g.exam_id = e.id and g.program_year_id = v_py))
       or exists (select 1 from public.exam_attempts a where a.exam_id = e.id and a.user_id = v_uid)
     );

  return jsonb_build_object('status', 'ok', 'exams', v_list);
end;
$$;

create or replace function public.exam_get(p_exam_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_py  uuid;
  e     public.exams%rowtype;
begin
  if v_uid is null then
    return jsonb_build_object('status', 'unauthenticated');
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
  if not (
       exists (select 1 from public.exam_groups g where g.exam_id = e.id and g.program_year_id = v_py)
    or exists (select 1 from public.exam_attempts a where a.exam_id = e.id and a.user_id = v_uid)
  ) then
    return jsonb_build_object('status', 'not_found');
  end if;

  perform public.exam_expire_due(v_uid, p_exam_id);
  return jsonb_build_object('status', 'ok', 'exam', public.exam_student_view(p_exam_id, v_uid));
end;
$$;

-- Start (or resume) an attempt. Returns a status code, never raises for
-- ordinary refusals so a wrong-password counter is always saved.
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
  if e.selection_mode = 'fixed' then
    select array_agg(q.id order by eq.sort_order, q.id) into v_qids
      from public.exam_questions eq
      join public.qcm_questions q on q.id = eq.question_id
     where eq.exam_id = e.id and q.is_active and public.exam_question_usable(q.id);
  else
    select array_agg(x.id) into v_qids
      from (
        select q.id
          from public.qcm_questions q
          join public.qcm_lessons l on l.id = q.lesson_id
          join public.exam_pool_modules pm on pm.module_id = l.module_id and pm.exam_id = e.id
         where q.is_active and public.exam_question_usable(q.id)
         order by random()
         limit coalesce(e.question_count, 0)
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
    join public.qcm_questions q on q.id = t.qid;

  insert into public.exam_attempt_keys (attempt_id, question_id, correct_option_ids)
  select v_attempt, o.question_id, array_agg(o.id order by o.id)
    from public.qcm_options o
   where o.question_id = any (v_qids) and o.is_correct
   group by o.question_id;

  return jsonb_build_object('status', 'ok', 'attempt_id', v_attempt, 'resumed', false);
end;
$$;

-- Everything the exam screen needs. NEVER includes which options are correct.
create or replace function public.exam_attempt_state(p_attempt uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  a     public.exam_attempts%rowtype;
  e     public.exams%rowtype;
  v_q   jsonb;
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
  if a.status <> 'in_progress' then
    return jsonb_build_object('status', 'finished', 'attempt_status', a.status);
  end if;

  select * into e from public.exams where id = a.exam_id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', q.question_id,
           'position', q.position,
           'text', q.question_text,
           'text_en', q.question_text_en,
           'image_url', q.image_url,
           'options', q.options,
           'multiple', q.multiple,
           'selected', to_jsonb(coalesce(ans.option_ids, '{}'::uuid[]))
         ) order by q.position), '[]'::jsonb)
    into v_q
    from public.exam_attempt_questions q
    left join public.exam_attempt_answers ans
      on ans.attempt_id = q.attempt_id and ans.question_id = q.question_id
   where q.attempt_id = a.id;

  return jsonb_build_object(
    'status', 'ok',
    'attempt_id', a.id,
    'exam_id', e.id,
    'title', e.title,
    'server_now', clock_timestamp(),
    'deadline_at', a.deadline_at,
    'started_at', a.started_at,
    'duration_minutes', e.duration_minutes,
    'remaining_seconds', round(greatest(0, extract(epoch from (a.deadline_at - clock_timestamp())))::numeric, 2),
    'questions', v_q
  );
end;
$$;

create or replace function public.exam_save_answer(p_attempt uuid, p_question uuid, p_option_ids uuid[])
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_uid  uuid := auth.uid();
  a      public.exam_attempts%rowtype;
  q      public.exam_attempt_questions%rowtype;
  v_ids  uuid[];
  v_bad  integer;
  v_now  timestamptz;
begin
  if v_uid is null then
    return jsonb_build_object('status', 'unauthenticated');
  end if;
  if p_option_ids is not null and cardinality(p_option_ids) > 20 then
    return jsonb_build_object('status', 'invalid_option');
  end if;

  select * into a from public.exam_attempts
   where id = p_attempt and user_id = v_uid for update;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  if a.status <> 'in_progress' then
    return jsonb_build_object('status', 'finished', 'attempt_status', a.status);
  end if;

  v_now := clock_timestamp();
  if v_now > a.deadline_at + interval '5 seconds' then
    perform public.exam_finalize(a.id, 'expired');
    return jsonb_build_object('status', 'expired');
  end if;

  select * into q from public.exam_attempt_questions
   where attempt_id = a.id and question_id = p_question;
  if not found then
    return jsonb_build_object('status', 'invalid_question');
  end if;

  select coalesce(array_agg(distinct x), '{}'::uuid[]) into v_ids from unnest(coalesce(p_option_ids, '{}'::uuid[])) x;

  select count(*) into v_bad
    from unnest(v_ids) x
   where x::text not in (select el ->> 'id' from jsonb_array_elements(q.options) el);
  if v_bad > 0 or (not q.multiple and cardinality(v_ids) > 1) then
    return jsonb_build_object('status', 'invalid_option');
  end if;

  insert into public.exam_attempt_answers as ans (attempt_id, question_id, option_ids, answered_at)
  values (a.id, p_question, v_ids, v_now)
  on conflict (attempt_id, question_id)
  do update set option_ids = excluded.option_ids, answered_at = excluded.answered_at;

  return jsonb_build_object(
    'status', 'ok',
    'remaining_seconds', round(greatest(0, extract(epoch from (a.deadline_at - clock_timestamp())))::numeric, 2)
  );
end;
$$;

create or replace function public.exam_submit(p_attempt uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  a     public.exam_attempts%rowtype;
begin
  if v_uid is null then
    return jsonb_build_object('status', 'unauthenticated');
  end if;
  select * into a from public.exam_attempts
   where id = p_attempt and user_id = v_uid for update;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  if a.status <> 'in_progress' then
    return jsonb_build_object('status', 'ok', 'attempt_status', a.status, 'already', true);
  end if;

  if clock_timestamp() > a.deadline_at + interval '5 seconds' then
    perform public.exam_finalize(a.id, 'expired');
  else
    perform public.exam_finalize(a.id, 'submitted');
  end if;
  select status into a.status from public.exam_attempts where id = p_attempt;
  return jsonb_build_object('status', 'ok', 'attempt_status', a.status, 'already', false);
end;
$$;

-- Result + review. Score and answers are returned ONLY when released.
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
             'result', case
                         when coalesce(cardinality(ans.option_ids), 0) = 0 then 'unanswered'
                         when ans.option_ids <@ k.correct_option_ids and k.correct_option_ids <@ ans.option_ids then 'correct'
                         else 'incorrect' end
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
           'unanswered_count', a.unanswered_count,
           'review', v_review
         ) || v_base;
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin functions (admin / super_admin only)
-- ---------------------------------------------------------------------------

create or replace function public.exam_set_password(p_exam_id uuid, p_password text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Only admins can change an exam password.' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.exams where id = p_exam_id) then
    return jsonb_build_object('status', 'not_found');
  end if;

  if p_password is null or btrim(p_password) = '' then
    update public.exams set password_hash = null where id = p_exam_id;
    delete from public.exam_password_attempts where exam_id = p_exam_id;
    return jsonb_build_object('status', 'ok', 'has_password', false);
  end if;
  if char_length(p_password) < 4 or char_length(p_password) > 100 then
    return jsonb_build_object('status', 'invalid', 'message', 'Use 4 to 100 characters.');
  end if;

  update public.exams set password_hash = crypt(p_password, gen_salt('bf')) where id = p_exam_id;
  delete from public.exam_password_attempts where exam_id = p_exam_id;
  return jsonb_build_object('status', 'ok', 'has_password', true);
end;
$$;

create or replace function public.exam_allow_retake(p_exam_id uuid, p_user_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Only admins can allow a retake.' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.exams where id = p_exam_id)
     or not exists (select 1 from public.users where id = p_user_id and role::text = 'student') then
    return jsonb_build_object('status', 'not_found');
  end if;
  insert into public.exam_retakes as r (exam_id, user_id, extra_attempts)
  values (p_exam_id, p_user_id, 1)
  on conflict (exam_id, user_id) do update set extra_attempts = r.extra_attempts + 1;
  return jsonb_build_object('status', 'ok');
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


-- Create or update an exam (settings + groups + questions + pool) in ONE step,
-- so a published exam is never half-edited. p_groups / p_questions / p_modules
-- = NULL leaves that part untouched (used once an exam has attempts).
create or replace function public.exam_admin_save(
  p_id         uuid,
  p_fields     jsonb,
  p_groups     uuid[] default null,
  p_questions  uuid[] default null,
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
    if p_questions is not null then
      delete from public.exam_questions where exam_id = v_id;
      insert into public.exam_questions (exam_id, question_id, sort_order)
      select v_id, t.q, min(t.ord)::integer
        from unnest(p_questions) with ordinality as t(q, ord)
       group by t.q;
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
      'question_count', case when e.selection_mode = 'random' then e.question_count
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
    'questions', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', q.id, 'text', left(coalesce(q.question_text, ''), 220),
               'active', q.is_active, 'usable', public.exam_question_usable(q.id)
             ) order by eq.sort_order, q.id), '[]'::jsonb)
        from public.exam_questions eq join public.qcm_questions q on q.id = eq.question_id
       where eq.exam_id = e.id),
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

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
revoke all on function public.exam_question_usable(uuid)        from public, anon, authenticated;
revoke all on function public.exam_finalize(uuid, text)         from public, anon, authenticated;
revoke all on function public.exam_expire_due(uuid, uuid)       from public, anon, authenticated;
revoke all on function public.exam_released(uuid)               from public, anon, authenticated;
revoke all on function public.exam_student_view(uuid, uuid)     from public, anon, authenticated;

revoke all on function public.exam_list()                       from public, anon;
revoke all on function public.exam_get(uuid)                    from public, anon;
revoke all on function public.exam_start(uuid, text)            from public, anon;
revoke all on function public.exam_attempt_state(uuid)          from public, anon;
revoke all on function public.exam_save_answer(uuid, uuid, uuid[]) from public, anon;
revoke all on function public.exam_submit(uuid)                 from public, anon;
revoke all on function public.exam_result(uuid)                 from public, anon;
revoke all on function public.exam_set_password(uuid, text)     from public, anon;
revoke all on function public.exam_allow_retake(uuid, uuid)     from public, anon;
revoke all on function public.exam_admin_results(uuid)          from public, anon;
revoke all on function public.exam_admin_save(uuid, jsonb, uuid[], uuid[], uuid[]) from public, anon;
revoke all on function public.exam_admin_list()                 from public, anon;
revoke all on function public.exam_admin_get(uuid)              from public, anon;

grant execute on function public.exam_list()                       to authenticated;
grant execute on function public.exam_get(uuid)                    to authenticated;
grant execute on function public.exam_start(uuid, text)            to authenticated;
grant execute on function public.exam_attempt_state(uuid)          to authenticated;
grant execute on function public.exam_save_answer(uuid, uuid, uuid[]) to authenticated;
grant execute on function public.exam_submit(uuid)                 to authenticated;
grant execute on function public.exam_result(uuid)                 to authenticated;
grant execute on function public.exam_set_password(uuid, text)     to authenticated;
grant execute on function public.exam_allow_retake(uuid, uuid)     to authenticated;
grant execute on function public.exam_admin_results(uuid)          to authenticated;
grant execute on function public.exam_admin_save(uuid, jsonb, uuid[], uuid[], uuid[]) to authenticated;
grant execute on function public.exam_admin_list()                 to authenticated;
grant execute on function public.exam_admin_get(uuid)              to authenticated;

notify pgrst, 'reload schema';

commit;
