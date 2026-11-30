-- ============================================================================
-- 0027_enrollment_subscription.sql
-- Course access now has three subscription types:
--   exam     → expires after N days (per-course setting by super admin)
--   yearly   → expires after 365 days
--   lifetime → never expires (expires_at = null)
-- ============================================================================

begin;

do $$ begin
  if not exists (select 1 from pg_type where typname = 'course_sub_type') then
    create type public.course_sub_type as enum ('exam', 'yearly', 'lifetime');
  end if;
end $$;

-- Add subscription type + expiry to enrollments.
alter table public.enrollments
  add column if not exists subscription_type public.course_sub_type,
  add column if not exists expires_at        timestamptz;

-- Per-course exam duration (days). Null = admin hasn't set it yet (defaults to 30).
alter table public.courses
  add column if not exists exam_duration_days integer;

-- Index for fast expiry checks.
create index if not exists idx_enrollments_expiry
  on public.enrollments (student_id, course_id, status, expires_at);

commit;
