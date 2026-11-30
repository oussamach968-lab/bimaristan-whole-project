-- ============================================================================
-- 0013_qcm_sub_plan_nullable.sql
-- Free instructor subscriptions aren't tied to a paid plan, so plan_id must be
-- allowed to be NULL. (Paid subs still set it.)
-- Run AFTER 0009/0010.
-- ============================================================================

begin;

alter table public.qcm_subscriptions
  alter column plan_id drop not null;

commit;
