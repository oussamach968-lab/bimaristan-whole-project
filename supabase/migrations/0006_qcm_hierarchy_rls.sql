-- ============================================================================
-- 0006_qcm_hierarchy_rls.sql
-- Row-level security for the new qcm_units and qcm_lessons tables, mirroring
-- the existing qcm_modules / qcm_questions rules:
--   * students/anyone signed in can READ active rows
--   * staff (mod/instructor) can read their own + insert
--   * super_admin/admin manage everything
-- Run AFTER 0005.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- qcm_units
-- ---------------------------------------------------------------------------
alter table public.qcm_units enable row level security;

drop policy if exists "qcm_units_select_active" on public.qcm_units;
create policy "qcm_units_select_active"
  on public.qcm_units for select
  using (is_active = true);

drop policy if exists "qcm_units_select_staff_own" on public.qcm_units;
create policy "qcm_units_select_staff_own"
  on public.qcm_units for select
  using (created_by = auth.uid());

drop policy if exists "qcm_units_admin_all" on public.qcm_units;
create policy "qcm_units_admin_all"
  on public.qcm_units for all
  using (public.is_super_admin() or public.current_user_role() = 'admin')
  with check (public.is_super_admin() or public.current_user_role() = 'admin');

drop policy if exists "qcm_units_insert_staff" on public.qcm_units;
create policy "qcm_units_insert_staff"
  on public.qcm_units for insert
  with check (public.is_staff());

-- ---------------------------------------------------------------------------
-- qcm_lessons
-- ---------------------------------------------------------------------------
alter table public.qcm_lessons enable row level security;

drop policy if exists "qcm_lessons_select_active" on public.qcm_lessons;
create policy "qcm_lessons_select_active"
  on public.qcm_lessons for select
  using (is_active = true);

drop policy if exists "qcm_lessons_select_staff_own" on public.qcm_lessons;
create policy "qcm_lessons_select_staff_own"
  on public.qcm_lessons for select
  using (created_by = auth.uid());

drop policy if exists "qcm_lessons_admin_all" on public.qcm_lessons;
create policy "qcm_lessons_admin_all"
  on public.qcm_lessons for all
  using (public.is_super_admin() or public.current_user_role() = 'admin')
  with check (public.is_super_admin() or public.current_user_role() = 'admin');

drop policy if exists "qcm_lessons_insert_staff" on public.qcm_lessons;
create policy "qcm_lessons_insert_staff"
  on public.qcm_lessons for insert
  with check (public.is_staff());

commit;
