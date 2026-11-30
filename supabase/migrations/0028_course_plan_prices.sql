-- ============================================================================
-- 0028_course_plan_prices.sql
-- Separate price per subscription plan on each course.
-- If a plan price is null, that plan is not offered for that course.
-- ============================================================================

begin;

alter table public.courses
  add column if not exists price_exam     numeric,
  add column if not exists price_yearly   numeric,
  add column if not exists price_lifetime numeric;

commit;
