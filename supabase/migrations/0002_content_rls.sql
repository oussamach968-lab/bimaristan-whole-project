-- ============================================================================
-- 0002_content_rls.sql
-- Row-Level Security + approval workflow for your EXISTING content tables.
-- No tables are created here — this only attaches ownership columns (where
-- missing) and policies to what you already have.
--
-- Real tables used:
--   courses(id, instructor_id, status course_status, ...)
--     course_status = draft | pending_review | published | unpublished | archived
--   course_sections(id, course_id, ...)
--   course_lessons(id, section_id, is_free_preview, ...)
--   qcm_modules(id, created_by, is_active, ...)
--   qcm_questions(id, module_id, created_by, is_active, ...)
--   qcm_options(id, question_id, is_correct, ...)
--
-- Approval model:
--   * "live" course  = status 'published'
--   * "awaiting admin"= status 'pending_review'
--   * mod/instructor may edit their own course only while NOT published
--   * only super admin may set status 'published'
--   * QCM: an admin-controlled is_active flag gates visibility; only super
--     admin may flip is_active true.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Ownership helper columns (safe if they already exist).
-- courses already has instructor_id; we add created_by so a MOD who authors a
-- course on an instructor's behalf is tracked, plus review audit columns.
-- ---------------------------------------------------------------------------
alter table public.courses add column if not exists created_by   uuid references public.users (id) on delete set null;
alter table public.courses add column if not exists reviewed_by  uuid references public.users (id) on delete set null;
alter table public.courses add column if not exists reviewed_at  timestamptz;
alter table public.courses add column if not exists reject_reason text;

alter table public.qcm_modules add column if not exists reviewed_by uuid references public.users (id) on delete set null;
alter table public.qcm_modules add column if not exists reviewed_at timestamptz;

alter table public.qcm_questions add column if not exists reviewed_by uuid references public.users (id) on delete set null;
alter table public.qcm_questions add column if not exists reviewed_at timestamptz;

-- Helper: does the current user own this course (as instructor or author)?
create or replace function public.owns_course(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.courses c
    where c.id = p_course_id
      and (c.instructor_id = auth.uid() or c.created_by = auth.uid())
  );
$$;

-- ---------------------------------------------------------------------------
-- Approval guard: only a super admin may move a course INTO 'published', and
-- doing so stamps the reviewer. Mods/instructors may set 'pending_review'.
-- ---------------------------------------------------------------------------
create or replace function public.enforce_course_approval()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    if new.status = 'published' and not public.is_super_admin() then
      raise exception 'Only a super admin can publish a course';
    end if;
    if new.status in ('published', 'unpublished', 'archived') then
      new.reviewed_by := auth.uid();
      new.reviewed_at := now();
    end if;
    if new.status = 'published' and new.published_at is null then
      new.published_at := now();
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists courses_approval_guard on public.courses;
create trigger courses_approval_guard
  before update on public.courses
  for each row execute function public.enforce_course_approval();

-- ===========================================================================
-- RLS — courses
-- ===========================================================================
alter table public.courses enable row level security;

-- READ: published courses are visible to everyone signed in (catalog).
drop policy if exists "courses_select_published" on public.courses;
create policy "courses_select_published"
  on public.courses for select
  using (status = 'published');

-- READ: a course's instructor/author always sees it in any status.
drop policy if exists "courses_select_own" on public.courses;
create policy "courses_select_own"
  on public.courses for select
  using (instructor_id = auth.uid() or created_by = auth.uid());

-- READ: super admin sees everything (incl. the pending_review queue).
drop policy if exists "courses_select_admin" on public.courses;
create policy "courses_select_admin"
  on public.courses for select
  using (public.is_super_admin());

-- INSERT: staff create courses they own; never directly published unless admin.
drop policy if exists "courses_insert_staff" on public.courses;
create policy "courses_insert_staff"
  on public.courses for insert
  with check (
    public.is_staff()
    and (instructor_id = auth.uid() or created_by = auth.uid())
    and (public.is_super_admin() or status in ('draft', 'pending_review'))
  );

-- UPDATE: super admin anything (guard handles publish).
drop policy if exists "courses_update_admin" on public.courses;
create policy "courses_update_admin"
  on public.courses for update
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- UPDATE: owner may edit only while NOT published.
drop policy if exists "courses_update_own_unpublished" on public.courses;
create policy "courses_update_own_unpublished"
  on public.courses for update
  using (
    (instructor_id = auth.uid() or created_by = auth.uid())
    and status in ('draft', 'pending_review', 'unpublished')
  )
  with check (
    (instructor_id = auth.uid() or created_by = auth.uid())
    and status in ('draft', 'pending_review', 'unpublished')
  );

-- DELETE: owner only while draft, or super admin.
drop policy if exists "courses_delete_own_draft" on public.courses;
create policy "courses_delete_own_draft"
  on public.courses for delete
  using (
    public.is_super_admin()
    or ((instructor_id = auth.uid() or created_by = auth.uid()) and status = 'draft')
  );

-- ===========================================================================
-- RLS — course_sections / course_lessons (follow the parent course)
-- ===========================================================================
alter table public.course_sections enable row level security;

drop policy if exists "sections_select" on public.course_sections;
create policy "sections_select"
  on public.course_sections for select
  using (
    exists (
      select 1 from public.courses c
      where c.id = course_sections.course_id
        and (c.status = 'published' or c.instructor_id = auth.uid()
             or c.created_by = auth.uid() or public.is_super_admin())
    )
  );

drop policy if exists "sections_write_owner" on public.course_sections;
create policy "sections_write_owner"
  on public.course_sections for all
  using (public.is_super_admin() or public.owns_course(course_id))
  with check (public.is_super_admin() or public.owns_course(course_id));

alter table public.course_lessons enable row level security;

-- Lessons readable if the parent course is published OR you own it OR the
-- lesson is a free preview.
drop policy if exists "lessons_select" on public.course_lessons;
create policy "lessons_select"
  on public.course_lessons for select
  using (
    is_free_preview = true
    or exists (
      select 1
      from public.course_sections s
      join public.courses c on c.id = s.course_id
      where s.id = course_lessons.section_id
        and (c.status = 'published' or c.instructor_id = auth.uid()
             or c.created_by = auth.uid() or public.is_super_admin())
    )
  );

drop policy if exists "lessons_write_owner" on public.course_lessons;
create policy "lessons_write_owner"
  on public.course_lessons for all
  using (
    public.is_super_admin()
    or exists (
      select 1 from public.course_sections s
      where s.id = course_lessons.section_id and public.owns_course(s.course_id)
    )
  )
  with check (
    public.is_super_admin()
    or exists (
      select 1 from public.course_sections s
      where s.id = course_lessons.section_id and public.owns_course(s.course_id)
    )
  );

-- ===========================================================================
-- RLS — qcm_modules
-- Visibility gate = is_active (admin-controlled). Authors see their own drafts.
-- ===========================================================================
alter table public.qcm_modules enable row level security;

drop policy if exists "qcm_modules_select_active" on public.qcm_modules;
create policy "qcm_modules_select_active"
  on public.qcm_modules for select
  using (is_active = true);

drop policy if exists "qcm_modules_select_own" on public.qcm_modules;
create policy "qcm_modules_select_own"
  on public.qcm_modules for select
  using (created_by = auth.uid());

drop policy if exists "qcm_modules_select_admin" on public.qcm_modules;
create policy "qcm_modules_select_admin"
  on public.qcm_modules for select
  using (public.is_super_admin());

drop policy if exists "qcm_modules_insert_staff" on public.qcm_modules;
create policy "qcm_modules_insert_staff"
  on public.qcm_modules for insert
  with check (
    public.is_staff()
    and created_by = auth.uid()
    and (public.is_super_admin() or is_active = false)  -- can't self-activate
  );

drop policy if exists "qcm_modules_update_admin" on public.qcm_modules;
create policy "qcm_modules_update_admin"
  on public.qcm_modules for update
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- Author may edit their own module only while it's NOT active.
drop policy if exists "qcm_modules_update_own_inactive" on public.qcm_modules;
create policy "qcm_modules_update_own_inactive"
  on public.qcm_modules for update
  using (created_by = auth.uid() and is_active = false)
  with check (created_by = auth.uid() and is_active = false);

drop policy if exists "qcm_modules_delete" on public.qcm_modules;
create policy "qcm_modules_delete"
  on public.qcm_modules for delete
  using (public.is_super_admin() or (created_by = auth.uid() and is_active = false));

-- Guard: only super admin may activate a module.
create or replace function public.enforce_qcm_module_activation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_active = true and old.is_active = false and not public.is_super_admin() then
    raise exception 'Only a super admin can activate a QCM module';
  end if;
  if new.is_active is distinct from old.is_active then
    new.reviewed_by := auth.uid();
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists qcm_modules_activation_guard on public.qcm_modules;
create trigger qcm_modules_activation_guard
  before update on public.qcm_modules
  for each row execute function public.enforce_qcm_module_activation();

-- ===========================================================================
-- RLS — qcm_questions
-- Readable when the parent module is active, OR you authored it, OR you are an
-- instructor who owns a course in the same specialty/module link (free access),
-- OR super admin.
-- ===========================================================================
alter table public.qcm_questions enable row level security;

drop policy if exists "qcm_questions_select_active" on public.qcm_questions;
create policy "qcm_questions_select_active"
  on public.qcm_questions for select
  using (
    is_active = true
    and exists (
      select 1 from public.qcm_modules m
      where m.id = qcm_questions.module_id and m.is_active = true
    )
  );

drop policy if exists "qcm_questions_select_own" on public.qcm_questions;
create policy "qcm_questions_select_own"
  on public.qcm_questions for select
  using (created_by = auth.uid());

drop policy if exists "qcm_questions_select_admin" on public.qcm_questions;
create policy "qcm_questions_select_admin"
  on public.qcm_questions for select
  using (public.is_super_admin());

drop policy if exists "qcm_questions_insert_staff" on public.qcm_questions;
create policy "qcm_questions_insert_staff"
  on public.qcm_questions for insert
  with check (
    public.is_staff()
    and created_by = auth.uid()
    and (public.is_super_admin() or is_active = false)
  );

drop policy if exists "qcm_questions_update_admin" on public.qcm_questions;
create policy "qcm_questions_update_admin"
  on public.qcm_questions for update
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists "qcm_questions_update_own_inactive" on public.qcm_questions;
create policy "qcm_questions_update_own_inactive"
  on public.qcm_questions for update
  using (created_by = auth.uid() and is_active = false)
  with check (created_by = auth.uid() and is_active = false);

drop policy if exists "qcm_questions_delete" on public.qcm_questions;
create policy "qcm_questions_delete"
  on public.qcm_questions for delete
  using (public.is_super_admin() or (created_by = auth.uid() and is_active = false));

-- ===========================================================================
-- RLS — qcm_options (follow the parent question)
-- ===========================================================================
alter table public.qcm_options enable row level security;

drop policy if exists "qcm_options_select" on public.qcm_options;
create policy "qcm_options_select"
  on public.qcm_options for select
  using (
    exists (
      select 1 from public.qcm_questions q
      where q.id = qcm_options.question_id
        and (q.is_active = true or q.created_by = auth.uid() or public.is_super_admin())
    )
  );

drop policy if exists "qcm_options_write_owner" on public.qcm_options;
create policy "qcm_options_write_owner"
  on public.qcm_options for all
  using (
    public.is_super_admin()
    or exists (
      select 1 from public.qcm_questions q
      where q.id = qcm_options.question_id and q.created_by = auth.uid()
    )
  )
  with check (
    public.is_super_admin()
    or exists (
      select 1 from public.qcm_questions q
      where q.id = qcm_options.question_id and q.created_by = auth.uid()
    )
  );
