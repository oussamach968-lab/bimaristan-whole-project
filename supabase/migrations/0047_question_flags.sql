-- ============================================================================
-- 0047_question_flags.sql
-- "Flag this question": students report a problem with a question (wrong
-- answer, wrong explanation, typo, bad translation...). Admins and super
-- admins see the open reports, open the question to fix it, then mark the
-- reports resolved (or dismissed).
--
-- Needs 0044 first (admin_role() and admin_audit_log).
-- Safe to run more than once. Nothing existing is changed.
--
-- Rollback:
--   drop function if exists public.report_question(uuid, text, text);
--   drop function if exists public.admin_flag_count();
--   drop function if exists public.admin_flagged_questions(text, int, int);
--   drop function if exists public.admin_resolve_question_flags(uuid, text, text);
--   drop table if exists public.qcm_question_flags;
-- ============================================================================

create table if not exists public.qcm_question_flags (
  id              uuid primary key default gen_random_uuid(),
  question_id     uuid not null references public.qcm_questions (id) on delete cascade,
  user_id         uuid not null references public.users (id) on delete cascade,
  reason          text not null
                    check (reason in ('wrong_answer', 'wrong_explanation', 'typo', 'translation', 'unclear', 'other')),
  message         text check (message is null or char_length(message) <= 1000),
  status          text not null default 'open'
                    check (status in ('open', 'resolved', 'dismissed')),
  created_at      timestamptz not null default now(),
  resolved_at     timestamptz,
  resolved_by     uuid references public.users (id) on delete set null,
  resolution_note text check (resolution_note is null or char_length(resolution_note) <= 500)
);

-- One open report per student per question (a second report updates the first).
create unique index if not exists uq_question_flags_open_per_user
  on public.qcm_question_flags (question_id, user_id) where status = 'open';
create index if not exists idx_question_flags_status
  on public.qcm_question_flags (status, created_at desc);
create index if not exists idx_question_flags_question
  on public.qcm_question_flags (question_id);

alter table public.qcm_question_flags enable row level security;
revoke all on public.qcm_question_flags from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Student: report a question
-- ---------------------------------------------------------------------------
create or replace function public.report_question(p_question uuid, p_reason text, p_message text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_msg     text := nullif(btrim(coalesce(p_message, '')), '');
  v_updated boolean := false;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'Please sign in.');
  end if;
  if p_reason is null or p_reason not in ('wrong_answer', 'wrong_explanation', 'typo', 'translation', 'unclear', 'other') then
    return jsonb_build_object('ok', false, 'error', 'Choose what is wrong with the question.');
  end if;
  if v_msg is not null and char_length(v_msg) > 1000 then
    return jsonb_build_object('ok', false, 'error', 'Please keep the message under 1000 characters.');
  end if;
  if p_reason = 'other' and v_msg is null then
    return jsonb_build_object('ok', false, 'error', 'Please describe the problem.');
  end if;
  if not exists (select 1 from public.qcm_questions q where q.id = p_question) then
    return jsonb_build_object('ok', false, 'error', 'This question no longer exists.');
  end if;
  -- Flood guard: at most 30 reports per student per day.
  if (select count(*) from public.qcm_question_flags f
       where f.user_id = auth.uid() and f.created_at > now() - interval '1 day') >= 30 then
    return jsonb_build_object('ok', false, 'error', 'You have sent many reports today. Please try again tomorrow.');
  end if;

  if exists (select 1 from public.qcm_question_flags f
              where f.question_id = p_question and f.user_id = auth.uid() and f.status = 'open') then
    update public.qcm_question_flags
       set reason = p_reason, message = v_msg, created_at = now()
     where question_id = p_question and user_id = auth.uid() and status = 'open';
    v_updated := true;
  else
    insert into public.qcm_question_flags (question_id, user_id, reason, message)
    values (p_question, auth.uid(), p_reason, v_msg);
  end if;

  return jsonb_build_object('ok', true, 'updated', v_updated);
end;
$$;
revoke all on function public.report_question(uuid, text, text) from public, anon;
grant execute on function public.report_question(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: how many questions have open reports (for the badge). 0 for others.
-- ---------------------------------------------------------------------------
create or replace function public.admin_flag_count()
returns int
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if public.admin_role() is null then
    return 0;
  end if;
  return (select count(distinct f.question_id)::int from public.qcm_question_flags f where f.status = 'open');
end;
$$;
revoke all on function public.admin_flag_count() from public, anon;
grant execute on function public.admin_flag_count() to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: reported questions (one entry per question), newest report first.
-- p_status: open | resolved | dismissed
-- ---------------------------------------------------------------------------
create or replace function public.admin_flagged_questions(p_status text default 'open', p_limit int default 50, p_offset int default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_status text := case when p_status in ('open', 'resolved', 'dismissed') then p_status else 'open' end;
  v_limit  int  := greatest(1, least(coalesce(p_limit, 50), 100));
  v_offset int  := greatest(0, coalesce(p_offset, 0));
  v_total  int;
  v_items  jsonb;
begin
  if public.admin_role() is null then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  select count(distinct f.question_id)::int into v_total
    from public.qcm_question_flags f where f.status = v_status;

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
      where f.status = v_status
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
$$;
revoke all on function public.admin_flagged_questions(text, int, int) from public, anon;
grant execute on function public.admin_flagged_questions(text, int, int) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: close all open reports on a question
-- ---------------------------------------------------------------------------
create or replace function public.admin_resolve_question_flags(p_question uuid, p_status text, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_n    int;
begin
  if public.admin_role() is null then
    return jsonb_build_object('ok', false, 'error', 'Only admins can do this.');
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
$$;
revoke all on function public.admin_resolve_question_flags(uuid, text, text) from public, anon;
grant execute on function public.admin_resolve_question_flags(uuid, text, text) to authenticated;
