-- ============================================================================
-- 0068_faculty_staff.sql
--
-- 1. Moderators per faculty (faculty_mods), set by the super admin on the
--    "Faculty responsibles" page. Unlike faculty_admins, they get no payments.
-- 2. Question reports: the admins and moderators of a faculty see and close
--    only the reports of questions of their faculty. The super admin sees all.
--    (Report notifications follow the same rule.)
-- 3. Exam blancs: the admins and moderators of a faculty create and manage
--    exams of their faculty only (groups, bank questions and modules of their
--    faculty). The super admin manages all exams.
-- 4. Ebooks: the author is notified when someone gets their book (paid,
--    free, or given by an admin).
--
-- Student-side exam functions, MCQ subscriptions and payments are not changed.
-- Needs 0036/0037 (exams), 0047 (flags), 0054/0055, 0063 (ebooks).
-- Safe to run more than once.
-- ============================================================================

-- 1. moderators of each faculty ------------------------------------------------
create table if not exists public.faculty_mods (
  faculty_id  uuid not null references public.qcm_faculties (id) on delete cascade,
  user_id     uuid not null references public.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (faculty_id, user_id)
);
create index if not exists idx_faculty_mods_user on public.faculty_mods (user_id);
alter table public.faculty_mods enable row level security;
revoke all on public.faculty_mods from anon, authenticated;

-- helpers ------------------------------------------------------------------------
-- faculties a person looks after: admin -> faculty_admins, mod -> faculty_mods (active accounts only)
create or replace function public.staff_faculty_ids(p_user uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select fa.faculty_id from public.faculty_admins fa join public.users u on u.id = fa.user_id
   where fa.user_id = p_user and u.role::text = 'admin' and u.status::text = 'active'
  union
  select fm.faculty_id from public.faculty_mods fm join public.users u on u.id = fm.user_id
   where fm.user_id = p_user and u.role::text = 'mod' and u.status::text = 'active'
$$;

-- the signed-in staff member's role (super_admin / admin / mod), or null
create or replace function public.staff_role()
returns text language sql stable security definer set search_path = public as $$
  select u.role::text from public.users u
   where u.id = auth.uid() and u.role::text in ('super_admin', 'admin', 'mod') and u.status::text = 'active'
$$;

create or replace function public.question_faculty_id(p_question uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select y.faculty_id
    from public.qcm_questions q
    left join public.qcm_lessons l on l.id = q.lesson_id
    join public.qcm_modules m on m.id = coalesce(l.module_id, q.module_id)
    join public.qcm_units un on un.id = m.unit_id
    join public.qcm_years y on y.id = un.year_id
   where q.id = p_question
$$;

create or replace function public.module_faculty_id(p_module uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select y.faculty_id from public.qcm_modules m
    join public.qcm_units un on un.id = m.unit_id
    join public.qcm_years y on y.id = un.year_id
   where m.id = p_module
$$;

-- exam groups (program years) belong to a faculty through their MCQ year
create or replace function public.program_year_faculty_id(p_py uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select y.faculty_id from public.program_years py join public.qcm_years y on y.id = py.qcm_year_id where py.id = p_py
$$;

create or replace function public.in_my_faculties(p_faculty uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.staff_role() = 'super_admin'
      or (p_faculty is not null and exists (select 1 from public.staff_faculty_ids(auth.uid()) f where f = p_faculty))
$$;

-- 2. question reports --------------------------------------------------------------
create or replace function public.flag_in_scope(p_question uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.staff_role() = 'super_admin'
      or (public.staff_role() in ('admin', 'mod') and public.in_my_faculties(public.question_faculty_id(p_question)))
$$;

-- may this person edit this MCQ question? (used by the app for faculty moderators)
create or replace function public.can_fix_question(p_question uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.flag_in_scope(p_question)
$$;

CREATE OR REPLACE FUNCTION public.admin_flag_count()
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if public.staff_role() is null then
    return 0;
  end if;
  return (select count(distinct f.question_id)::int from public.qcm_question_flags f where f.status = 'open' and public.flag_in_scope(f.question_id));
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_flagged_questions(p_status text DEFAULT 'open'::text, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_status text := case when p_status in ('open', 'resolved', 'dismissed') then p_status else 'open' end;
  v_limit  int  := greatest(1, least(coalesce(p_limit, 50), 100));
  v_offset int  := greatest(0, coalesce(p_offset, 0));
  v_total  int;
  v_items  jsonb;
begin
  if public.staff_role() is null then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  select count(distinct f.question_id)::int into v_total
    from public.qcm_question_flags f where f.status = v_status and public.flag_in_scope(f.question_id);

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.last_reported_at desc), '[]'::jsonb) into v_items
  from (
    select
      g.question_id,
      q.question_text::text                       as question_text,
      q.is_active                                 as is_active,
      q.lesson_id,
      l.title::text                               as lesson_title,
      m.id                                        as specialty_id,
      m.title::text                               as specialty_title,
      un.id                                       as unit_id,
      un.year_id,
      y.faculty_id,
      g.report_count,
      g.last_reported_at,
      g.reasons,
      g.reports
    from (
      select
        f.question_id,
        count(*)::int                               as report_count,
        max(f.created_at)                           as last_reported_at,
        (select jsonb_object_agg(r.reason, r.n)
           from (select f2.reason, count(*)::int as n
                   from public.qcm_question_flags f2
                  where f2.question_id = f.question_id and f2.status = v_status
                  group by f2.reason) r)             as reasons,
        (select coalesce(jsonb_agg(jsonb_build_object(
                  'id', x.id, 'reason', x.reason, 'message', x.message,
                  'reporter', x.reporter, 'created_at', x.created_at,
                  'resolution_note', x.resolution_note) order by x.created_at desc), '[]'::jsonb)
           from (select f3.id, f3.reason, f3.message, f3.created_at, f3.resolution_note,
                        coalesce(nullif(u.full_name::text, ''), u.email::text, 'Student') as reporter
                   from public.qcm_question_flags f3
                   left join public.users u on u.id = f3.user_id
                  where f3.question_id = f.question_id and f3.status = v_status
                  order by f3.created_at desc
                  limit 8) x)                        as reports
      from public.qcm_question_flags f
      where f.status = v_status and public.flag_in_scope(f.question_id)
      group by f.question_id
      order by max(f.created_at) desc
      limit v_limit offset v_offset
    ) g
    join public.qcm_questions q on q.id = g.question_id
    left join public.qcm_lessons l on l.id = q.lesson_id
    left join public.qcm_modules m on m.id = l.module_id
    left join public.qcm_units un on un.id = m.unit_id
    left join public.qcm_years y on y.id = un.year_id
  ) t;

  return jsonb_build_object('total', v_total, 'items', v_items);
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_resolve_question_flags(p_question uuid, p_status text, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_n    int;
begin
  if public.staff_role() is null then
    return jsonb_build_object('ok', false, 'error', 'Only admins and moderators can do this.');
  end if;
  if not public.flag_in_scope(p_question) then
    return jsonb_build_object('ok', false, 'error', 'This question is not in your faculty.');
  end if;
  if p_status not in ('resolved', 'dismissed') then
    return jsonb_build_object('ok', false, 'error', 'Unknown action.');
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    return jsonb_build_object('ok', false, 'error', 'Please keep the note under 500 characters.');
  end if;

  update public.qcm_question_flags
     set status = p_status, resolved_at = now(), resolved_by = auth.uid(), resolution_note = v_note
   where question_id = p_question and status = 'open';
  get diagnostics v_n = row_count;

  if v_n = 0 then
    return jsonb_build_object('ok', false, 'error', 'There are no open reports on this question.');
  end if;

  insert into public.admin_audit_log (admin_id, action, target_user_id, target_id, details)
  values (auth.uid(), 'question_flags_' || p_status, null, p_question,
          jsonb_build_object('reports', v_n, 'note', v_note));

  return jsonb_build_object('ok', true, 'closed', v_n);
end;
$function$;


-- 3. exam blancs ------------------------------------------------------------------
-- may manage exams at all: super admin, or an admin / mod with at least one faculty
create or replace function public.exam_staff_any()
returns boolean language sql stable security definer set search_path = public as $$
  select public.staff_role() = 'super_admin'
      or (public.staff_role() in ('admin', 'mod') and exists (select 1 from public.staff_faculty_ids(auth.uid())))
$$;

-- is this exam one of mine? every group of the exam must be in my faculties
-- (an exam without groups yet: only the person who created it)
create or replace function public.exam_in_scope(p_exam uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when public.staff_role() = 'super_admin' then true
    when not public.exam_staff_any() then false
    when not exists (select 1 from public.exam_groups g where g.exam_id = p_exam)
      then exists (select 1 from public.exams e where e.id = p_exam and e.created_by = auth.uid())
    else not exists (
      select 1 from public.exam_groups g
       where g.exam_id = p_exam
         and not public.in_my_faculties(public.program_year_faculty_id(g.program_year_id)))
  end
$$;

-- change the status / delete (the app used to write the table directly, which only admins could)
create or replace function public.exam_admin_set_status(p_exam_id uuid, p_status text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.exam_in_scope(p_exam_id) then
    raise exception 'You can only manage exams of your faculty.' using errcode = 'insufficient_privilege';
  end if;
  update public.exams set status = p_status where id = p_exam_id;
  if not found then return jsonb_build_object('status', 'not_found'); end if;
  return jsonb_build_object('status', 'ok');
end;
$$;

create or replace function public.exam_admin_delete(p_exam_id uuid)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.exam_in_scope(p_exam_id) then
    raise exception 'You can only manage exams of your faculty.' using errcode = 'insufficient_privilege';
  end if;
  delete from public.exams where id = p_exam_id;
  if not found then return jsonb_build_object('status', 'not_found'); end if;
  return jsonb_build_object('status', 'ok');
end;
$$;

CREATE OR REPLACE FUNCTION public.exam_admin_list()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if not public.exam_staff_any() then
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
   where public.exam_in_scope(e.id)
  ), '[]'::jsonb);
end;
$function$;

CREATE OR REPLACE FUNCTION public.exam_admin_get(p_exam_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  e public.exams%rowtype;
begin
  if not public.exam_in_scope(p_exam_id) then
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
$function$;

CREATE OR REPLACE FUNCTION public.exam_admin_results(p_exam_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  e          public.exams%rowtype;
  v_stats    jsonb;
  v_rows     jsonb;
  v_eligible integer;
begin
  if not public.exam_in_scope(p_exam_id) then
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
$function$;

CREATE OR REPLACE FUNCTION public.exam_allow_retake(p_exam_id uuid, p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if not public.exam_in_scope(p_exam_id) then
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
$function$;

CREATE OR REPLACE FUNCTION public.exam_set_password(p_exam_id uuid, p_password text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if not public.exam_in_scope(p_exam_id) then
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
$function$;

CREATE OR REPLACE FUNCTION public.exam_admin_save(p_id uuid, p_fields jsonb, p_groups uuid[] DEFAULT NULL::uuid[], p_items jsonb DEFAULT NULL::jsonb, p_modules uuid[] DEFAULT NULL::uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
  if not public.exam_staff_any() then
    raise exception 'Only admins can manage exams.' using errcode = 'insufficient_privilege';
  end if;
  -- faculty admins / moderators: only their faculty's exams, groups, questions and modules
  if public.staff_role() <> 'super_admin' then
    if v_id is not null and not public.exam_in_scope(v_id) then
      raise exception 'You can only manage exams of your faculty.' using errcode = 'insufficient_privilege';
    end if;
    if (v_id is null and (p_groups is null or cardinality(p_groups) = 0))
       or (p_groups is not null and (cardinality(p_groups) = 0 or exists (
            select 1 from unnest(p_groups) g where not public.in_my_faculties(public.program_year_faculty_id(g))))) then
      return jsonb_build_object('status', 'invalid', 'message', 'Choose at least one group, and only groups of your faculty.');
    end if;
    if p_items is not null and jsonb_typeof(p_items) = 'array' and exists (
         select 1 from jsonb_array_elements(p_items) as bi(item)
          where bi.item ->> 'kind' = 'bank'
            and not public.in_my_faculties(public.question_faculty_id((bi.item ->> 'id')::uuid))) then
      return jsonb_build_object('status', 'invalid', 'message', 'You can only use bank questions of your faculty.');
    end if;
    if p_modules is not null and exists (
         select 1 from unnest(p_modules) m where not public.in_my_faculties(public.module_faculty_id(m))) then
      return jsonb_build_object('status', 'invalid', 'message', 'You can only use modules of your faculty.');
    end if;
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
$function$;

-- report notifications: only the reports of my faculties (mods get them too)
CREATE OR REPLACE FUNCTION public.sync_my_notifications(p_force boolean DEFAULT false)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  uid       uuid := auth.uid();
  v_role    text;
  v_last    timestamptz;
  v_due     int;
  v_access  boolean;
  v_today   text := to_char(now() at time zone 'Africa/Algiers', 'YYYY-MM-DD');
begin
  if uid is null then
    return 0;
  end if;

  select u.role::text into v_role from public.users u where u.id = uid;
  if v_role is null then
    return 0;
  end if;

  select s.last_synced_at into v_last from public.notification_state s where s.user_id = uid;
  if v_last is not null and not coalesce(p_force, false) and v_last > now() - interval '3 minutes' then
    return (select count(*)::int from public.user_notifications n where n.user_id = uid and n.read_at is null);
  end if;

  insert into public.notification_state (user_id, last_synced_at) values (uid, now())
  on conflict (user_id) do update set last_synced_at = excluded.last_synced_at;

  -- Keep the list tidy: forget anything older than 90 days.
  delete from public.user_notifications where user_id = uid and created_at < now() - interval '90 days';

  ---------------------------------------------------------------------------
  -- 1. QCM subscription ending: about a week before, and 3 days before.
  --    (Skipped when the student already renewed.)
  ---------------------------------------------------------------------------
  insert into public.user_notifications (user_id, kind, title, body, href, data, dedupe_key, created_at)
  select uid, 'subscription_ending',
         case when s.expires_at <= now() + interval '3 days'
              then 'Your subscription ends in 3 days'
              else 'Your subscription ends in about a week' end,
         'Your QCM subscription ends on ' || to_char(s.expires_at at time zone 'Africa/Algiers', 'FMDD Mon YYYY')
           || '. Renew before then so you do not lose access to the QCM bank and flashcards.',
         '/dashboard/subscribe',
         jsonb_build_object('expires_at', s.expires_at),
         case when s.expires_at <= now() + interval '3 days' then 'sub3:' else 'sub7:' end || s.id::text,
         now()
    from public.qcm_subscriptions s
   where s.user_id = uid
     and s.status = 'active'
     and s.expires_at > now()
     and s.expires_at <= now() + interval '7 days'
     and not exists (
       select 1 from public.qcm_subscriptions s2
        where s2.user_id = uid and s2.status = 'active'
          and s2.id <> s.id and s2.expires_at > s.expires_at
     )
  on conflict (user_id, dedupe_key) do nothing;

  ---------------------------------------------------------------------------
  -- 2. Course access ending (courses that expire): a week and 3 days before.
  ---------------------------------------------------------------------------
  insert into public.user_notifications (user_id, kind, title, body, href, data, dedupe_key, created_at)
  select uid, 'course_ending',
         case when e.expires_at <= now() + interval '3 days'
              then 'Your access to "' || c.title || '" ends in 3 days'
              else 'Your access to "' || c.title || '" ends in about a week' end,
         'Access ends on ' || to_char(e.expires_at at time zone 'Africa/Algiers', 'FMDD Mon YYYY') || '.',
         '/dashboard/courses/' || c.slug || '/learn',
         jsonb_build_object('expires_at', e.expires_at, 'course_id', c.id),
         case when e.expires_at <= now() + interval '3 days' then 'enr3:' else 'enr7:' end || e.id::text,
         now()
    from public.enrollments e
    join public.courses c on c.id = e.course_id
   where e.student_id = uid
     and e.status = 'active'
     and e.expires_at is not null
     and e.expires_at > now()
     and e.expires_at <= now() + interval '7 days'
  on conflict (user_id, dedupe_key) do nothing;

  ---------------------------------------------------------------------------
  -- 3. New lessons in a course I bought (one notification per course per day).
  ---------------------------------------------------------------------------
  insert into public.user_notifications (user_id, kind, title, body, href, data, dedupe_key, created_at)
  select uid, 'new_lessons',
         case when g.n = 1 then 'New lesson in "' || g.title || '"'
              else g.n || ' new lessons in "' || g.title || '"' end,
         case when g.n = 1 then g.first_title
              else g.first_title || ' and ' || (g.n - 1) || ' more' end,
         '/dashboard/courses/' || g.slug || '/learn',
         jsonb_build_object('n', g.n, 'course_id', g.course_id),
         'lessons:' || g.course_id::text || ':' || g.d::text,
         g.latest
    from (
      select c.id as course_id, c.title, c.slug,
             (l.created_at at time zone 'Africa/Algiers')::date as d,
             count(distinct l.id)::int as n,
             (array_agg(l.title order by l.sort_order, l.created_at))[1] as first_title,
             max(l.created_at) as latest
        from public.enrollments e
        join public.courses c on c.id = e.course_id
        join public.course_sections cs on cs.course_id = c.id
        join public.course_lessons l on l.section_id = cs.id
       where e.student_id = uid
         and e.status = 'active'
         and (e.expires_at is null or e.expires_at > now())
         and l.created_at is not null
         and l.created_at > greatest(e.created_at, now() - interval '14 days')
       group by c.id, c.title, c.slug, (l.created_at at time zone 'Africa/Algiers')::date
    ) g
  on conflict (user_id, dedupe_key) do update
    set title = excluded.title,
        body = excluded.body,
        data = excluded.data,
        created_at = excluded.created_at,
        read_at = case when (public.user_notifications.data ->> 'n') is distinct from (excluded.data ->> 'n')
                       then null else public.user_notifications.read_at end;

  ---------------------------------------------------------------------------
  -- 4. Flashcards due today (only for people who can use flashcards).
  ---------------------------------------------------------------------------
  v_access := v_role in ('super_admin', 'admin', 'mod')
              or exists (select 1 from public.qcm_subscriptions s
                          where s.user_id = uid and s.status = 'active' and s.expires_at > now());
  if v_access then
    select count(*)::int into v_due from public.flashcards f
     where f.user_id = uid and f.next_review_at <= now();
    if v_due > 0 then
      insert into public.user_notifications (user_id, kind, title, body, href, data, dedupe_key, created_at)
      values (uid, 'flashcards_due', 'Flashcards to review today',
              case when v_due = 1 then '1 card is ready for revision.'
                   else v_due || ' cards are ready for revision.' end,
              '/dashboard/flashcards/revision',
              jsonb_build_object('n', v_due),
              'cards:' || v_today, now())
      on conflict (user_id, dedupe_key) do update
        set body = excluded.body, data = excluded.data;
    end if;
  end if;

  ---------------------------------------------------------------------------
  -- 5. The admin's reply to a question I reported.
  ---------------------------------------------------------------------------
  insert into public.user_notifications (user_id, kind, title, body, href, data, dedupe_key, created_at)
  select uid, 'flag_reply',
         case f.status when 'resolved' then 'Your report was fixed'
                       else 'Your report was reviewed' end,
         coalesce(nullif(btrim(f.resolution_note), ''),
                  case f.status when 'resolved' then 'Thank you. The question has been corrected.'
                                else 'We looked at it and found no problem with the question.' end),
         null,
         jsonb_build_object(
           'status', f.status,
           'question', left(btrim(regexp_replace(coalesce(q.question_text, ''), '<[^>]*>', ' ', 'g')), 140),
           'reason', f.reason,
           'your_message', f.message,
           'reply', nullif(btrim(f.resolution_note), ''),
           'by', coalesce(nullif(a.full_name::text, ''), 'Bimaristan team'),
           'by_role', case a.role::text when 'super_admin' then 'Admin' when 'admin' then 'Admin'
                                        when 'mod' then 'Moderator' else 'Team' end),
         'flagres:' || f.id::text,
         f.resolved_at
    from public.qcm_question_flags f
    left join public.qcm_questions q on q.id = f.question_id
    left join public.users a on a.id = f.resolved_by
   where f.user_id = uid
     and f.status in ('resolved', 'dismissed')
     and f.resolved_at is not null
     and f.resolved_at > now() - interval '60 days'
  on conflict (user_id, dedupe_key) do nothing;

  ---------------------------------------------------------------------------
  -- Admin-only: what happened on the platform.
  ---------------------------------------------------------------------------
  if v_role in ('admin', 'super_admin', 'mod') then

    -- a student bought (or was given) a QCM subscription
    insert into public.user_notifications (user_id, kind, title, body, href, data, dedupe_key, created_at)
    select uid, 'admin_subscription',
           case when coalesce(s.amount, 0) = 0
                then 'Subscription granted to ' || coalesce(nullif(u.full_name::text, ''), u.email::text, 'a student')
                else coalesce(nullif(u.full_name::text, ''), u.email::text, 'A student') || ' bought a subscription' end,
           coalesce(y.label::text, 'QCM') || case when coalesce(s.amount, 0) > 0
                then ' - ' || trim(to_char(s.amount, 'FM999G999G990')) || ' DZD' else '' end,
           '/dashboard/admin/students/' || s.user_id::text,
           jsonb_build_object('subscription_id', s.id, 'student_id', s.user_id),
           'asub:' || s.id::text,
           coalesce(s.starts_at, s.created_at)
      from public.qcm_subscriptions s
      join public.users u on u.id = s.user_id
      left join public.qcm_years y on y.id = s.year_id
     where s.status = 'active'
       and s.user_id <> uid
       and coalesce(s.starts_at, s.created_at) > now() - interval '7 days'
       and (
         (v_role = 'super_admin' and coalesce(s.amount, 0) = 0)
         or (v_role = 'admin' and s.faculty_id in (select fa.faculty_id from public.faculty_admins fa where fa.user_id = uid))
       )
    on conflict (user_id, dedupe_key) do nothing;

    -- (course purchases: the super admin now gets a detailed "payment confirmed" notification instead)

    -- a question was reported (one notification per question)
    insert into public.user_notifications (user_id, kind, title, body, href, data, dedupe_key, created_at)
    select uid, 'admin_flag',
           case when g.n = 1 then 'A question was reported' else 'A question was reported ' || g.n || ' times' end,
           left(btrim(regexp_replace(coalesce(g.question_text, ''), '<[^>]*>', ' ', 'g')), 120),
           '/dashboard/admin/flags',
           jsonb_build_object('n', g.n, 'question_id', g.question_id),
           'aflag:' || g.question_id::text,
           g.latest
      from (
        select f.question_id, q.question_text, count(*)::int as n, max(f.created_at) as latest
          from public.qcm_question_flags f
          join public.qcm_questions q on q.id = f.question_id
         where f.status = 'open'
           and (v_role = 'super_admin'
                or exists (select 1 from public.staff_faculty_ids(uid) sf where sf = public.question_faculty_id(f.question_id)))
         group by f.question_id, q.question_text
      ) g
    on conflict (user_id, dedupe_key) do update
      set title = excluded.title,
          body = excluded.body,
          data = excluded.data,
          created_at = excluded.created_at,
          read_at = case when (public.user_notifications.data ->> 'n') is distinct from (excluded.data ->> 'n')
                         then null else public.user_notifications.read_at end;

    -- other admins / moderators added questions (one notification per person per day)
    insert into public.user_notifications (user_id, kind, title, body, href, data, dedupe_key, created_at)
    select uid, 'admin_new_questions',
           coalesce(nullif(a.full_name::text, ''), a.email::text, 'Someone')
             || ' added ' || g.n || case when g.n = 1 then ' question' else ' questions' end,
           case when g.pending > 0 then g.pending || ' waiting for review.' else 'All reviewed.' end,
           case when g.pending > 0 then '/dashboard/admin/qcm-review' else '/dashboard/admin/qcm' end,
           jsonb_build_object('n', g.n, 'pending', g.pending, 'author_id', g.author),
           'aq:' || g.author::text || ':' || g.d::text,
           g.latest
      from (
        select q.created_by as author,
               (q.created_at at time zone 'Africa/Algiers')::date as d,
               count(*)::int as n,
               count(*) filter (where q.is_active = false and q.reviewed_at is null)::int as pending,
               max(q.created_at) as latest
          from public.qcm_questions q
         where q.created_by is not null
           and q.created_by <> uid
           and q.created_at > now() - interval '7 days'
           and (
             v_role = 'super_admin'
             or exists (
               select 1
                 from public.qcm_modules m
                 join public.qcm_units un on un.id = m.unit_id
                 join public.qcm_years yy on yy.id = un.year_id
                 join public.faculty_admins fa on fa.faculty_id = yy.faculty_id and fa.user_id = uid
                where m.id = coalesce((select l.module_id from public.qcm_lessons l where l.id = q.lesson_id), q.module_id)
             )
           )
         group by q.created_by, (q.created_at at time zone 'Africa/Algiers')::date
      ) g
      join public.users a on a.id = g.author
    on conflict (user_id, dedupe_key) do update
      set title = excluded.title,
          body = excluded.body,
          href = excluded.href,
          data = excluded.data,
          created_at = excluded.created_at,
          read_at = case when (public.user_notifications.data ->> 'n') is distinct from (excluded.data ->> 'n')
                         then null else public.user_notifications.read_at end;
  end if;

  return (select count(*)::int from public.user_notifications n where n.user_id = uid and n.read_at is null);
end;
$function$;


-- 4. ebooks: tell the author when someone gets their book -----------------------------
create or replace function public.book_purchase_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  b   record;
  who text;
begin
  if new.status <> 'active' or (tg_op = 'UPDATE' and old.status = 'active') then
    return new;
  end if;
  select bk.id, bk.title, bk.instructor_id into b from public.books bk where bk.id = new.book_id;
  if b.instructor_id is null or b.instructor_id = new.student_id then
    return new;
  end if;
  select coalesce(nullif(u.full_name::text, ''), u.email::text, 'A student') into who from public.users u where u.id = new.student_id;
  insert into public.user_notifications (user_id, kind, title, body, href, data, dedupe_key, created_at)
  values (
    b.instructor_id, 'book_bought',
    case when new.plan = 'free' then coalesce(who, 'A student') || ' added your free book'
         when coalesce(new.source, '') = 'admin_grant' then coalesce(who, 'A student') || ' was given your book'
         else coalesce(who, 'A student') || ' bought your book' end,
    b.title || case new.plan when 'exam' then ' · Exam access' when 'yearly' then ' · 1 year' when 'lifetime' then ' · Lifetime'
                             when 'free' then ' · Free' else '' end
            || case when coalesce(new.paid_amount, 0) > 0 then ' · ' || trim(to_char(new.paid_amount, 'FM999G999G990')) || ' DZD' else '' end,
    '/dashboard/instructor/books/' || b.id::text,
    jsonb_build_object('book_id', b.id, 'purchase_id', new.id, 'student_id', new.student_id),
    'bookbuy:' || new.id::text,
    now()
  )
  on conflict (user_id, dedupe_key) do nothing;
  return new;
exception when others then
  return new; -- a notification must never stop a purchase
end;
$$;

drop trigger if exists trg_book_purchase_notify on public.book_purchases;
create trigger trg_book_purchase_notify
  after insert or update of status on public.book_purchases
  for each row execute function public.book_purchase_notify();

-- permissions -------------------------------------------------------------------------------
revoke all on function public.staff_faculty_ids(uuid) from public, anon;
revoke all on function public.question_faculty_id(uuid) from public, anon;
revoke all on function public.module_faculty_id(uuid) from public, anon;
revoke all on function public.program_year_faculty_id(uuid) from public, anon;
revoke all on function public.in_my_faculties(uuid) from public, anon;
revoke all on function public.flag_in_scope(uuid) from public, anon;
revoke all on function public.can_fix_question(uuid) from public, anon;
revoke all on function public.exam_staff_any() from public, anon;
revoke all on function public.exam_in_scope(uuid) from public, anon;
revoke all on function public.exam_admin_set_status(uuid, text) from public, anon;
revoke all on function public.exam_admin_delete(uuid) from public, anon;
revoke all on function public.book_purchase_notify() from public, anon, authenticated;
grant execute on function public.staff_role() to authenticated;
grant execute on function public.staff_faculty_ids(uuid) to authenticated, service_role;
grant execute on function public.question_faculty_id(uuid) to authenticated, service_role;
grant execute on function public.module_faculty_id(uuid) to authenticated, service_role;
grant execute on function public.program_year_faculty_id(uuid) to authenticated, service_role;
grant execute on function public.in_my_faculties(uuid) to authenticated;
grant execute on function public.flag_in_scope(uuid) to authenticated;
grant execute on function public.can_fix_question(uuid) to authenticated;
grant execute on function public.exam_staff_any() to authenticated;
grant execute on function public.exam_in_scope(uuid) to authenticated;
grant execute on function public.exam_admin_set_status(uuid, text) to authenticated;
grant execute on function public.exam_admin_delete(uuid) to authenticated;
