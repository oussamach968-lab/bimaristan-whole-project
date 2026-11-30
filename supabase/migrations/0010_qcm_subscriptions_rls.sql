-- ============================================================================
-- 0010_qcm_subscriptions_rls.sql
-- Security for the Path B subscription tables.
--
--   qcm_plans:
--     * anyone signed in can read ACTIVE plans (to see pricing)
--     * super_admin/admin manage plans
--   qcm_subscriptions:
--     * a user can read THEIR OWN subscriptions
--     * super_admin/admin can read all
--     * WRITES happen server-side via the service-role key only (no client
--       insert/update policy → clients cannot self-activate a subscription).
-- Run AFTER 0009.
-- ============================================================================

begin;

-- qcm_plans ----------------------------------------------------------------
alter table public.qcm_plans enable row level security;

drop policy if exists "qcm_plans_select_active" on public.qcm_plans;
create policy "qcm_plans_select_active"
  on public.qcm_plans for select
  using (is_active = true);

drop policy if exists "qcm_plans_admin_all" on public.qcm_plans;
create policy "qcm_plans_admin_all"
  on public.qcm_plans for all
  using (public.is_super_admin() or public.current_user_role() = 'admin')
  with check (public.is_super_admin() or public.current_user_role() = 'admin');

-- qcm_subscriptions --------------------------------------------------------
alter table public.qcm_subscriptions enable row level security;

drop policy if exists "qcm_subs_select_own" on public.qcm_subscriptions;
create policy "qcm_subs_select_own"
  on public.qcm_subscriptions for select
  using (user_id = auth.uid());

drop policy if exists "qcm_subs_admin_all" on public.qcm_subscriptions;
create policy "qcm_subs_admin_all"
  on public.qcm_subscriptions for all
  using (public.is_super_admin() or public.current_user_role() = 'admin')
  with check (public.is_super_admin() or public.current_user_role() = 'admin');

-- NOTE: no INSERT/UPDATE policy for normal users on qcm_subscriptions.
-- All creation/activation is done server-side with the service-role client,
-- which bypasses RLS. This guarantees a student cannot mark themselves active.

commit;
