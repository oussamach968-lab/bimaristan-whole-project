-- ============================================================================
-- 0012_enrollments_slickpay.sql
-- Adds a SlickPay invoice reference to enrollments so paid course purchases can
-- be verified server-side before the enrollment is activated (mirrors how
-- qcm_subscriptions stores slickpay_invoice_id).
-- Run AFTER existing migrations. Safe: just adds a nullable column.
-- ============================================================================

begin;

alter table public.enrollments
  add column if not exists slickpay_invoice_id text;

commit;
