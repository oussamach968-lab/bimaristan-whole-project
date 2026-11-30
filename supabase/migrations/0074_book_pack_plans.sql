-- ============================================================================
-- 0074_book_pack_plans.sql
-- Ebook packs get the same three options as single ebooks: Exam access,
-- 1 Year and Lifetime, each with its own price (no price = not offered).
-- Existing packs keep their price on the access length they had.
-- Additive only. Safe to run more than once.
-- ============================================================================
begin;

alter table public.book_packs add column if not exists price_exam     numeric check (price_exam is null or price_exam >= 0);
alter table public.book_packs add column if not exists price_yearly   numeric check (price_yearly is null or price_yearly >= 0);
alter table public.book_packs add column if not exists price_lifetime numeric check (price_lifetime is null or price_lifetime >= 0);

-- move the old single price to its access length (only packs not converted yet)
update public.book_packs
   set price_exam     = case when plan = 'exam'     then price end,
       price_yearly   = case when plan = 'yearly'   then price end,
       price_lifetime = case when plan = 'lifetime' then price end
 where price_exam is null and price_yearly is null and price_lifetime is null and price is not null;

-- the old single price is no longer required
alter table public.book_packs alter column price drop not null;

-- which access length the student bought (card payments)
alter table public.book_pack_orders add column if not exists plan text check (plan is null or plan in ('exam', 'yearly', 'lifetime'));

notify pgrst, 'reload schema';
commit;
