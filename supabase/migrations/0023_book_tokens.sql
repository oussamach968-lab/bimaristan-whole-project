-- ============================================================================
-- 0023_book_tokens.sql
-- Single-use QR/link tokens included in physical books.
-- Each token grants 7 days of QCM access for a specific faculty + year.
-- ============================================================================

begin;

create table if not exists public.book_tokens (
  id           uuid primary key default gen_random_uuid(),
  token        text not null unique,              -- the URL-safe random string
  batch_name   text not null,                     -- e.g. "2nd Year Medicine 2026 Print Run"
  faculty_id   uuid not null references public.qcm_faculties (id) on delete restrict,
  year_id      uuid not null references public.qcm_years (id) on delete restrict,
  status       text not null default 'unused'     -- unused | used
    check (status in ('unused', 'used')),
  used_by      uuid references public.users (id) on delete set null,
  used_at      timestamptz,
  created_by   uuid references public.users (id) on delete set null,
  created_at   timestamptz not null default now()
);

create index if not exists idx_book_tokens_token      on public.book_tokens (token);
create index if not exists idx_book_tokens_batch      on public.book_tokens (batch_name);
create index if not exists idx_book_tokens_faculty    on public.book_tokens (faculty_id, year_id);
create index if not exists idx_book_tokens_status     on public.book_tokens (status);

alter table public.book_tokens enable row level security;

-- Only staff can read all tokens; students can read a token by its token value
-- (needed to display the activation page without being logged in yet).
drop policy if exists "book_tokens_staff_all" on public.book_tokens;
create policy "book_tokens_staff_all" on public.book_tokens
  for all using (public.is_staff());

drop policy if exists "book_tokens_public_read" on public.book_tokens;
create policy "book_tokens_public_read" on public.book_tokens
  for select using (true);  -- anyone can look up a token by value to show activation page

commit;
