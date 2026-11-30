-- ============================================================================
-- 0015_courses_boost_discount.sql
-- Catalog monetization (Batch B):
--   * boost_rank      → higher sorts first in Explore (paid-ads style boosting)
--   * discount_percent→ 0–100 % off, for event sales
--   * discount_until  → discount is active only until this timestamp (null = no end)
-- All nullable / defaulted, safe to run after existing migrations.
-- ============================================================================

begin;

alter table public.courses
  add column if not exists boost_rank integer not null default 0,
  add column if not exists discount_percent integer,
  add column if not exists discount_until timestamptz;

create index if not exists idx_courses_boost on public.courses (boost_rank desc);

commit;
