-- ============================================================================
-- 0073_book_pack_manual.sql
-- Ebook packs can be paid by BaridiMob / CCP when all their books are by the
-- same author (the money goes to that author, who confirms the payment, like
-- for a single book). Additive only. Safe to run more than once.
-- ============================================================================
begin;

alter table public.manual_payments add column if not exists book_pack_id uuid references public.book_packs (id) on delete set null;

-- one open BaridiMob / CCP request per student and pack
create unique index if not exists uq_manual_payments_open_book_pack
  on public.manual_payments (student_id, book_pack_id)
  where book_pack_id is not null and status in ('awaiting_proof', 'submitted');

notify pgrst, 'reload schema';
commit;
