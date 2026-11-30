-- ============================================================================
-- 0035_exams_tables.sql
-- Feature 4 (Exam Blancs / timed exam simulations) — tables, rules, security.
--
-- ADDITIVE ONLY. Creates 10 new tables. It does not touch qcm_questions,
-- qcm_options, qcm_attempts (practice), courses, wallet, payments, the
-- leaderboard or analytics. Safe to re-run.
--
--   exams                     the exam definition (settings, status, password HASH)
--   exam_groups               which program years (Feature 1 catalog) may sit it
--   exam_questions            fixed question set = references to existing questions
--   exam_pool_modules         random mode: modules to draw questions from
--   exam_retakes              extra attempts an admin granted to one student
--   exam_attempts             one row per attempt: server start time + deadline
--   exam_attempt_questions    FROZEN copy of the questions/options of that attempt
--   exam_attempt_keys         the answer key of that attempt (no student access)
--   exam_attempt_answers      the student's saved answers
--   exam_password_attempts    wrong-password counter (lock-out)
--
-- WHO CAN TOUCH WHAT
--   * Students have NO direct access to any of these tables. Everything they do
--     goes through the functions in 0036, which run as the table owner and use
--     the logged-in user (auth.uid()) — never a user id sent by the browser.
--   * Admins (admin / super_admin) manage exams through row policies. The
--     password hash column is not readable or writable by anyone through the
--     API; it is set only by exam_set_password() in 0036.
--   * Once an exam has attempts, its questions / groups / duration are locked.
--   * A finished attempt can never be changed (trigger).
--
-- Run AFTER 0034 (needs Feature 1 tables). Then run 0036.
--
-- ROLLBACK (removes the feature; practice data is untouched):
--   drop table if exists public.exam_password_attempts, public.exam_attempt_answers,
--     public.exam_attempt_keys, public.exam_attempt_questions, public.exam_attempts,
--     public.exam_retakes, public.exam_pool_modules, public.exam_questions,
--     public.exam_groups, public.exams cascade;
--   drop function if exists public.exam_touch_updated_at(), public.exam_validate_publish(),
--     public.exam_lock_structure(), public.exam_lock_exam_fields(), public.exam_guard_attempt();
-- ============================================================================

begin;

-- Password hashing (already available on Supabase; no-op if installed).
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- 1. Exam definition
-- ---------------------------------------------------------------------------
create table if not exists public.exams (
  id                uuid primary key default gen_random_uuid(),
  title             text not null,
  description       text,
  instructions      text,
  status            text not null default 'draft',
  duration_minutes  integer not null default 60,
  starts_at         timestamptz,
  ends_at           timestamptz,
  selection_mode    text not null default 'fixed',
  question_count    integer,            -- random mode: how many to draw
  allow_review      boolean not null default true,
  results_release   text not null default 'immediately',
  max_attempts      integer not null default 1,
  password_hash     text,               -- never exposed (column privileges)
  has_password      boolean generated always as (password_hash is not null) stored,
  created_by        uuid,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  published_at      timestamptz,
  constraint exams_title_ok check (btrim(title) <> '' and char_length(title) <= 200),
  constraint exams_status_ok check (status in ('draft', 'published', 'closed', 'archived')),
  constraint exams_duration_ok check (duration_minutes between 1 and 600),
  constraint exams_window_ok check (starts_at is null or ends_at is null or ends_at > starts_at),
  constraint exams_mode_ok check (selection_mode in ('fixed', 'random')),
  constraint exams_count_ok check (question_count is null or question_count between 1 and 300),
  constraint exams_release_ok check (results_release in ('immediately', 'after_close')),
  constraint exams_attempts_ok check (max_attempts between 1 and 10)
);
create index if not exists idx_exams_status on public.exams (status);

create table if not exists public.exam_groups (
  exam_id          uuid not null references public.exams (id) on delete cascade,
  program_year_id  uuid not null references public.program_years (id) on delete restrict,
  primary key (exam_id, program_year_id)
);
create index if not exists idx_exam_groups_py on public.exam_groups (program_year_id);

-- Questions are REFERENCES to the existing bank. Removing a question from the
-- bank simply drops it from draft exams; running/finished attempts keep their
-- own frozen copy.
create table if not exists public.exam_questions (
  exam_id      uuid not null references public.exams (id) on delete cascade,
  question_id  uuid not null references public.qcm_questions (id) on delete cascade,
  sort_order   integer not null default 0,
  primary key (exam_id, question_id)
);
create index if not exists idx_exam_questions_question on public.exam_questions (question_id);

create table if not exists public.exam_pool_modules (
  exam_id    uuid not null references public.exams (id) on delete cascade,
  module_id  uuid not null references public.qcm_modules (id) on delete cascade,
  primary key (exam_id, module_id)
);

create table if not exists public.exam_retakes (
  exam_id         uuid not null references public.exams (id) on delete cascade,
  user_id         uuid not null references public.users (id) on delete cascade,
  extra_attempts  integer not null default 0 check (extra_attempts >= 0),
  primary key (exam_id, user_id)
);

-- ---------------------------------------------------------------------------
-- 2. Attempts (the server clock decides started_at and deadline_at)
-- ---------------------------------------------------------------------------
create table if not exists public.exam_attempts (
  id              uuid primary key default gen_random_uuid(),
  exam_id         uuid not null references public.exams (id) on delete restrict,
  user_id         uuid not null references public.users (id) on delete cascade,
  attempt_no      integer not null,
  status          text not null default 'in_progress',
  started_at      timestamptz not null default now(),
  deadline_at     timestamptz not null,
  submitted_at    timestamptz,
  question_count  integer not null default 0,
  score           numeric(5,1),
  correct_count   integer,
  incorrect_count integer,
  unanswered_count integer,
  constraint exam_attempts_status_ok check (status in ('in_progress', 'submitted', 'expired')),
  constraint exam_attempts_deadline_ok check (deadline_at > started_at),
  constraint exam_attempts_unique_no unique (exam_id, user_id, attempt_no)
);
-- At most ONE running attempt per student and exam (blocks "start again" tricks).
create unique index if not exists uq_exam_attempts_active
  on public.exam_attempts (exam_id, user_id) where status = 'in_progress';
create index if not exists idx_exam_attempts_user on public.exam_attempts (user_id, started_at desc);
create index if not exists idx_exam_attempts_exam on public.exam_attempts (exam_id);
create index if not exists idx_exam_attempts_due
  on public.exam_attempts (deadline_at) where status = 'in_progress';

-- Frozen copy of what the student sees. No correct-answer flags in here.
create table if not exists public.exam_attempt_questions (
  attempt_id        uuid not null references public.exam_attempts (id) on delete cascade,
  question_id       uuid not null,   -- plain id (copy), survives bank deletions
  position          integer not null,
  question_text     text not null,
  question_text_en  text,
  image_url         text,
  explanation       text,
  explanation_en    text,
  options           jsonb not null,  -- [{id, text, text_en}] in display order
  multiple          boolean not null default false,
  primary key (attempt_id, question_id)
);

-- The answer key of that attempt. Never readable by students.
create table if not exists public.exam_attempt_keys (
  attempt_id          uuid not null,
  question_id         uuid not null,
  correct_option_ids  uuid[] not null,
  primary key (attempt_id, question_id),
  foreign key (attempt_id, question_id)
    references public.exam_attempt_questions (attempt_id, question_id) on delete cascade
);

create table if not exists public.exam_attempt_answers (
  attempt_id   uuid not null,
  question_id  uuid not null,
  option_ids   uuid[] not null default '{}',
  answered_at  timestamptz not null default now(),
  primary key (attempt_id, question_id),
  foreign key (attempt_id, question_id)
    references public.exam_attempt_questions (attempt_id, question_id) on delete cascade
);

create table if not exists public.exam_password_attempts (
  exam_id          uuid not null references public.exams (id) on delete cascade,
  user_id          uuid not null references public.users (id) on delete cascade,
  failures         integer not null default 0,
  locked_until     timestamptz,
  last_failure_at  timestamptz,
  primary key (exam_id, user_id)
);

-- ---------------------------------------------------------------------------
-- 3. Rules enforced inside the database
-- ---------------------------------------------------------------------------
create or replace function public.exam_touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists trg_exams_touch on public.exams;
create trigger trg_exams_touch before update on public.exams
  for each row execute function public.exam_touch_updated_at();

-- Publishing needs: at least one group and a usable question source.
-- One shared rule, used by the publish trigger and by the admin save function.
create or replace function public.exam_publish_problem(p_exam uuid, p_mode text, p_count integer)
returns text language plpgsql stable set search_path = public as $$
declare
  v_available integer;
begin
  if not exists (select 1 from public.exam_groups g where g.exam_id = p_exam) then
    return 'Choose at least one academic group before publishing.';
  end if;
  if p_mode = 'fixed' then
    if not exists (select 1 from public.exam_questions q where q.exam_id = p_exam) then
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

create or replace function public.exam_validate_publish()
returns trigger language plpgsql set search_path = public as $$
declare
  v_problem text;
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    if tg_op = 'INSERT' then
      raise exception 'Create the exam as a draft first.' using errcode = 'check_violation';
    end if;
    v_problem := public.exam_publish_problem(new.id, new.selection_mode, new.question_count);
    if v_problem is not null then
      raise exception '%', v_problem using errcode = 'check_violation';
    end if;
    new.published_at := coalesce(new.published_at, now());
  end if;
  return new;
end;
$$;
drop trigger if exists trg_exams_publish on public.exams;
create trigger trg_exams_publish before insert or update of status on public.exams
  for each row execute function public.exam_validate_publish();

-- Once anyone has started the exam, what they were given must not change.
create or replace function public.exam_lock_structure()
returns trigger language plpgsql set search_path = public as $$
declare
  v_exam uuid := coalesce(new.exam_id, old.exam_id);
begin
  -- A cascade from the question bank / exam delete is allowed (depth > 1).
  if pg_trigger_depth() > 1 then
    return coalesce(new, old);
  end if;
  if exists (select 1 from public.exam_attempts a where a.exam_id = v_exam) then
    raise exception 'This exam already has attempts, so its questions and groups are locked.'
      using errcode = 'check_violation';
  end if;
  return coalesce(new, old);
end;
$$;
drop trigger if exists trg_exam_groups_lock on public.exam_groups;
create trigger trg_exam_groups_lock before insert or update or delete on public.exam_groups
  for each row execute function public.exam_lock_structure();
drop trigger if exists trg_exam_questions_lock on public.exam_questions;
create trigger trg_exam_questions_lock before insert or update or delete on public.exam_questions
  for each row execute function public.exam_lock_structure();
drop trigger if exists trg_exam_pool_lock on public.exam_pool_modules;
create trigger trg_exam_pool_lock before insert or update or delete on public.exam_pool_modules
  for each row execute function public.exam_lock_structure();

create or replace function public.exam_lock_exam_fields()
returns trigger language plpgsql set search_path = public as $$
begin
  if (new.duration_minutes, new.selection_mode, new.question_count)
     is distinct from (old.duration_minutes, old.selection_mode, old.question_count)
     and exists (select 1 from public.exam_attempts a where a.exam_id = old.id) then
    raise exception 'This exam already has attempts, so its duration and question rules are locked.'
      using errcode = 'check_violation';
  end if;
  if new.status = 'draft' and old.status <> 'draft'
     and exists (select 1 from public.exam_attempts a where a.exam_id = old.id) then
    raise exception 'This exam already has attempts. Close or archive it instead of moving it back to draft.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_exams_lock_fields on public.exams;
create trigger trg_exams_lock_fields before update on public.exams
  for each row execute function public.exam_lock_exam_fields();

-- A finished attempt is final; timing and ownership can never change.
create or replace function public.exam_guard_attempt()
returns trigger language plpgsql set search_path = public as $$
begin
  if old.status <> 'in_progress' then
    raise exception 'A finished exam attempt cannot be changed.' using errcode = 'insufficient_privilege';
  end if;
  if (new.exam_id, new.user_id, new.started_at, new.deadline_at, new.attempt_no)
     is distinct from (old.exam_id, old.user_id, old.started_at, old.deadline_at, old.attempt_no) then
    raise exception 'Exam timing and ownership cannot be changed.' using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_exam_attempts_guard on public.exam_attempts;
create trigger trg_exam_attempts_guard before update on public.exam_attempts
  for each row execute function public.exam_guard_attempt();

-- ---------------------------------------------------------------------------
-- 4. Row Level Security + privileges
-- ---------------------------------------------------------------------------
alter table public.exams                  enable row level security;
alter table public.exam_groups            enable row level security;
alter table public.exam_questions         enable row level security;
alter table public.exam_pool_modules      enable row level security;
alter table public.exam_retakes           enable row level security;
alter table public.exam_attempts          enable row level security;
alter table public.exam_attempt_questions enable row level security;
alter table public.exam_attempt_keys      enable row level security;
alter table public.exam_attempt_answers   enable row level security;
alter table public.exam_password_attempts enable row level security;

-- Admin-only policies. No policy at all on the snapshot / key / answer /
-- password tables = nobody but the functions in 0036 can use them.
drop policy if exists exams_admin_all on public.exams;
create policy exams_admin_all on public.exams
  for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists exam_groups_admin_all on public.exam_groups;
create policy exam_groups_admin_all on public.exam_groups
  for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists exam_questions_admin_all on public.exam_questions;
create policy exam_questions_admin_all on public.exam_questions
  for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists exam_pool_admin_all on public.exam_pool_modules;
create policy exam_pool_admin_all on public.exam_pool_modules
  for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists exam_retakes_admin_read on public.exam_retakes;
create policy exam_retakes_admin_read on public.exam_retakes
  for select to authenticated using (public.is_super_admin());

drop policy if exists exam_attempts_admin_read on public.exam_attempts;
create policy exam_attempts_admin_read on public.exam_attempts
  for select to authenticated using (public.is_super_admin());

-- Privileges: start from nothing, then grant exactly what the admin screens need.
revoke all on public.exams, public.exam_groups, public.exam_questions,
  public.exam_pool_modules, public.exam_retakes, public.exam_attempts,
  public.exam_attempt_questions, public.exam_attempt_keys,
  public.exam_attempt_answers, public.exam_password_attempts
  from anon, authenticated;

-- exams: everything EXCEPT password_hash (and the generated has_password is read-only)
grant select (id, title, description, instructions, status, duration_minutes, starts_at,
              ends_at, selection_mode, question_count, allow_review, results_release,
              max_attempts, has_password, created_by, created_at, updated_at, published_at)
  on public.exams to authenticated;
grant insert (title, description, instructions, status, duration_minutes, starts_at, ends_at,
              selection_mode, question_count, allow_review, results_release, max_attempts, created_by)
  on public.exams to authenticated;
grant update (title, description, instructions, status, duration_minutes, starts_at, ends_at,
              selection_mode, question_count, allow_review, results_release, max_attempts)
  on public.exams to authenticated;
grant delete on public.exams to authenticated;

grant select, insert, update, delete on public.exam_groups       to authenticated;
grant select, insert, update, delete on public.exam_questions    to authenticated;
grant select, insert, update, delete on public.exam_pool_modules to authenticated;
grant select on public.exam_retakes to authenticated;
grant select on public.exam_attempts to authenticated;

notify pgrst, 'reload schema';

commit;
