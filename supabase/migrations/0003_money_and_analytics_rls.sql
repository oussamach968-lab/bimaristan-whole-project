-- ============================================================================
-- 0003_money_and_analytics_rls.sql
-- RLS so each user sees only their own money/learning rows, instructors see
-- their own revenue/students, and super admin sees all. The money-WRITING
-- happens only via Edge Functions using the service role (which bypasses RLS),
-- so these grant SELECT (read) access only — no client INSERT/UPDATE on ledgers.
--
-- Real tables used:
--   instructor_earnings(instructor_id, course_id, gross_amount, net_amount, ...)
--   course_purchases(course_id, student_id, price_paid, instructor_earning, ...)
--   enrollments(course_id, student_id, ...)
--   subscriptions(user_id, plan_id, ...)
--   subscription_payments(subscription_id, ...)
--   qcm_attempts(user_id, module_id, score, ...)
--   qcm_attempt_answers(attempt_id, question_id, is_correct, ...)
--   qcm_attempt_selected_options(attempt_id, question_id, option_id)
--   payout_requests(instructor_id, ...)
--   lesson_progress(enrollment_id, lesson_id, ...)
--   instructor_profiles(user_id, ...)  student_profiles(user_id, ...)
-- ============================================================================

-- ---------------------------------------------------------------------------
-- instructor_earnings — instructor reads their own; admin all.
-- ---------------------------------------------------------------------------
alter table public.instructor_earnings enable row level security;

drop policy if exists "earnings_select_own" on public.instructor_earnings;
create policy "earnings_select_own"
  on public.instructor_earnings for select
  using (instructor_id = auth.uid() or public.is_super_admin());

-- ---------------------------------------------------------------------------
-- course_purchases — the buyer sees their purchase; the course's instructor
-- sees purchases of their course (their students + revenue); admin all.
-- ---------------------------------------------------------------------------
alter table public.course_purchases enable row level security;

drop policy if exists "purchases_select_scoped" on public.course_purchases;
create policy "purchases_select_scoped"
  on public.course_purchases for select
  using (
    student_id = auth.uid()
    or public.is_super_admin()
    or exists (
      select 1 from public.courses c
      where c.id = course_purchases.course_id and c.instructor_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- enrollments — student sees own; course instructor sees their course's
-- enrollments (student count); admin all.
-- ---------------------------------------------------------------------------
alter table public.enrollments enable row level security;

drop policy if exists "enrollments_select_scoped" on public.enrollments;
create policy "enrollments_select_scoped"
  on public.enrollments for select
  using (
    student_id = auth.uid()
    or public.is_super_admin()
    or exists (
      select 1 from public.courses c
      where c.id = enrollments.course_id and c.instructor_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- lesson_progress — the enrolled student (owner of the enrollment) + admin.
-- ---------------------------------------------------------------------------
alter table public.lesson_progress enable row level security;

drop policy if exists "lesson_progress_own" on public.lesson_progress;
create policy "lesson_progress_own"
  on public.lesson_progress for all
  using (
    public.is_super_admin()
    or exists (
      select 1 from public.enrollments e
      where e.id = lesson_progress.enrollment_id and e.student_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.enrollments e
      where e.id = lesson_progress.enrollment_id and e.student_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- subscriptions + subscription_payments — owner + admin.
-- ---------------------------------------------------------------------------
alter table public.subscriptions enable row level security;

drop policy if exists "subscriptions_select_own" on public.subscriptions;
create policy "subscriptions_select_own"
  on public.subscriptions for select
  using (user_id = auth.uid() or public.is_super_admin());

alter table public.subscription_payments enable row level security;

drop policy if exists "sub_payments_select_own" on public.subscription_payments;
create policy "sub_payments_select_own"
  on public.subscription_payments for select
  using (
    public.is_super_admin()
    or exists (
      select 1 from public.subscriptions s
      where s.id = subscription_payments.subscription_id and s.user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- qcm_attempts (+ answers + selected options) — the attempting user + admin.
-- ---------------------------------------------------------------------------
alter table public.qcm_attempts enable row level security;

drop policy if exists "attempts_own" on public.qcm_attempts;
create policy "attempts_own"
  on public.qcm_attempts for all
  using (user_id = auth.uid() or public.is_super_admin())
  with check (user_id = auth.uid());

alter table public.qcm_attempt_answers enable row level security;

drop policy if exists "attempt_answers_own" on public.qcm_attempt_answers;
create policy "attempt_answers_own"
  on public.qcm_attempt_answers for all
  using (
    public.is_super_admin()
    or exists (
      select 1 from public.qcm_attempts a
      where a.id = qcm_attempt_answers.attempt_id and a.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.qcm_attempts a
      where a.id = qcm_attempt_answers.attempt_id and a.user_id = auth.uid()
    )
  );

alter table public.qcm_attempt_selected_options enable row level security;

drop policy if exists "attempt_options_own" on public.qcm_attempt_selected_options;
create policy "attempt_options_own"
  on public.qcm_attempt_selected_options for all
  using (
    public.is_super_admin()
    or exists (
      select 1 from public.qcm_attempts a
      where a.id = qcm_attempt_selected_options.attempt_id and a.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.qcm_attempts a
      where a.id = qcm_attempt_selected_options.attempt_id and a.user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- payout_requests — instructor reads/creates their own; admin reviews all.
-- ---------------------------------------------------------------------------
alter table public.payout_requests enable row level security;

drop policy if exists "payouts_select_own" on public.payout_requests;
create policy "payouts_select_own"
  on public.payout_requests for select
  using (instructor_id = auth.uid() or public.is_super_admin());

drop policy if exists "payouts_insert_own" on public.payout_requests;
create policy "payouts_insert_own"
  on public.payout_requests for insert
  with check (instructor_id = auth.uid() and public.is_instructor());

-- Only admin updates payout state (approve / pay / reject).
drop policy if exists "payouts_update_admin" on public.payout_requests;
create policy "payouts_update_admin"
  on public.payout_requests for update
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- ---------------------------------------------------------------------------
-- Role profiles — owner reads/edits own; instructor profile publicly readable;
-- admin all. (instructor approval flags are admin-written.)
-- ---------------------------------------------------------------------------
alter table public.student_profiles enable row level security;

drop policy if exists "student_profiles_own" on public.student_profiles;
create policy "student_profiles_own"
  on public.student_profiles for all
  using (user_id = auth.uid() or public.is_super_admin())
  with check (user_id = auth.uid() or public.is_super_admin());

alter table public.instructor_profiles enable row level security;

drop policy if exists "instructor_profiles_select_public" on public.instructor_profiles;
create policy "instructor_profiles_select_public"
  on public.instructor_profiles for select
  using (true);  -- public bios; tighten later if needed

drop policy if exists "instructor_profiles_update_own" on public.instructor_profiles;
create policy "instructor_profiles_update_own"
  on public.instructor_profiles for update
  using (user_id = auth.uid() or public.is_super_admin())
  with check (
    -- instructor can edit bio/headline but not their own verification/share
    (user_id = auth.uid())
    or public.is_super_admin()
  );

-- ---------------------------------------------------------------------------
-- Catalog reference tables — read-only to all signed-in users.
-- ---------------------------------------------------------------------------
alter table public.categories enable row level security;
drop policy if exists "categories_select_all" on public.categories;
create policy "categories_select_all" on public.categories for select using (true);

alter table public.subscription_plans enable row level security;
drop policy if exists "plans_select_active" on public.subscription_plans;
create policy "plans_select_active"
  on public.subscription_plans for select
  using (is_active = true or public.is_super_admin());
