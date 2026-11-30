-- ============================================================================
-- 0008_qcm_faculty_year_rls.sql
-- RLS for qcm_faculties and qcm_years, mirroring the units/lessons rules:
--   * anyone signed in reads active rows
--   * staff read their own + insert
--   * super_admin/admin manage everything
-- Run AFTER 0007.
-- ============================================================================

begin;

-- qcm_faculties ------------------------------------------------------------
alter table public.qcm_faculties enable row level security;

drop policy if exists "qcm_faculties_select_active" on public.qcm_faculties;
create policy "qcm_faculties_select_active"
  on public.qcm_faculties for select using (is_active = true);

drop policy if exists "qcm_faculties_select_staff_own" on public.qcm_faculties;
create policy "qcm_faculties_select_staff_own"
  on public.qcm_faculties for select using (created_by = auth.uid());

drop policy if exists "qcm_faculties_admin_all" on public.qcm_faculties;
create policy "qcm_faculties_admin_all"
  on public.qcm_faculties for all
  using (public.is_super_admin() or public.current_user_role() = 'admin')
  with check (public.is_super_admin() or public.current_user_role() = 'admin');

drop policy if exists "qcm_faculties_insert_staff" on public.qcm_faculties;
create policy "qcm_faculties_insert_staff"
  on public.qcm_faculties for insert with check (public.is_staff());

-- qcm_years ----------------------------------------------------------------
alter table public.qcm_years enable row level security;

drop policy if exists "qcm_years_select_active" on public.qcm_years;
create policy "qcm_years_select_active"
  on public.qcm_years for select using (is_active = true);

drop policy if exists "qcm_years_select_staff_own" on public.qcm_years;
create policy "qcm_years_select_staff_own"
  on public.qcm_years for select using (created_by = auth.uid());

drop policy if exists "qcm_years_admin_all" on public.qcm_years;
create policy "qcm_years_admin_all"
  on public.qcm_years for all
  using (public.is_super_admin() or public.current_user_role() = 'admin')
  with check (public.is_super_admin() or public.current_user_role() = 'admin');

drop policy if exists "qcm_years_insert_staff" on public.qcm_years;
create policy "qcm_years_insert_staff"
  on public.qcm_years for insert with check (public.is_staff());

commit;
