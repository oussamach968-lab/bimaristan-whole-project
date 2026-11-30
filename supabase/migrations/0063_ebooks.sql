-- 0063_ebooks.sql
-- Ebooks: instructors (authors) sell books made of one or more chapters (PDF each).
-- Students buy a book with the same 3 plans as courses (exam access / yearly / lifetime),
-- read it only inside Bimaristan (their email printed on every page), and can keep
-- it on their phone for offline reading inside the app.
--
--   books               : the book (cover, author, year, type, prices, status)
--   book_chapters       : the chapters, one PDF each, some can be free previews
--   book_purchases      : who has access, with which plan and until when
--   book_chapter_copies : each student's stamped copy of a chapter
--   book_annotations    : highlights, notes, underlines and pen drawings (private)
--   reader_state        : bookmarks + the page where the student stopped (books and lesson PDFs)
--   book_offline_keys   : the key that unlocks a chapter saved on the phone (checked every 3 days)
-- Also: books in payments (BaridiMob / CCP, card, wallet), promo codes and instructor payouts,
-- and the new pen / underline tools for lesson PDFs too.

-- ---------------------------------------------------------------------------
-- Books
-- ---------------------------------------------------------------------------
create table if not exists public.books (
  id                 uuid primary key default gen_random_uuid(),
  instructor_id      uuid references public.users (id) on delete set null,
  title              text not null check (length(btrim(title)) between 2 and 160),
  slug               text not null unique,
  author_name        text not null check (length(btrim(author_name)) between 2 and 120),
  description        text check (description is null or length(description) <= 5000),
  cover_path         text,
  study_year         text,
  kind               text not null default 'resume' check (kind in ('resume', 'reorganization', 'mcq', 'others')),
  language           text not null default 'fr',
  price_exam         numeric check (price_exam is null or price_exam >= 0),
  price_yearly       numeric check (price_yearly is null or price_yearly >= 0),
  price_lifetime     numeric check (price_lifetime is null or price_lifetime >= 0),
  exam_duration_days integer not null default 30 check (exam_duration_days between 1 and 365),
  payment_methods    text[] not null default array['slickpay', 'manual', 'wallet']::text[],
  status             text not null default 'draft' check (status in ('draft', 'pending_review', 'published', 'archived')),
  reject_reason      text,
  published_at       timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists idx_books_status on public.books (status, published_at desc);
create index if not exists idx_books_instructor on public.books (instructor_id);

create table if not exists public.book_chapters (
  id              uuid primary key default gen_random_uuid(),
  book_id         uuid not null references public.books (id) on delete cascade,
  title           text not null check (length(btrim(title)) between 1 and 200),
  sort_order      integer not null default 0,
  storage_path    text,
  size_bytes      bigint,
  is_free_preview boolean not null default false,
  created_at      timestamptz not null default now()
);
create index if not exists idx_book_chapters_book on public.book_chapters (book_id, sort_order);

create table if not exists public.book_purchases (
  id                  uuid primary key default gen_random_uuid(),
  book_id             uuid not null references public.books (id) on delete cascade,
  student_id          uuid not null references public.users (id) on delete cascade,
  plan                text not null check (plan in ('exam', 'yearly', 'lifetime', 'free')),
  status              text not null default 'pending' check (status in ('pending', 'active', 'revoked')),
  expires_at          timestamptz,
  source              text not null default 'purchase' check (source in ('purchase', 'free', 'promo', 'admin_grant')),
  paid_amount         numeric,
  slickpay_invoice_id text,
  activated_at        timestamptz,
  created_at          timestamptz not null default now(),
  constraint book_purchases_one unique (book_id, student_id)
);
create index if not exists idx_book_purchases_student on public.book_purchases (student_id, status);

create table if not exists public.book_chapter_copies (
  chapter_id uuid not null references public.book_chapters (id) on delete cascade,
  user_id    uuid not null references public.users (id) on delete cascade,
  path       text not null,
  created_at timestamptz not null default now(),
  primary key (chapter_id, user_id)
);

create table if not exists public.book_annotations (
  id          uuid primary key default gen_random_uuid(),
  chapter_id  uuid not null references public.book_chapters (id) on delete cascade,
  user_id     uuid not null references public.users (id) on delete cascade,
  page        int not null check (page >= 1),
  kind        text not null check (kind in ('highlight', 'note', 'underline', 'pen')),
  x           numeric not null check (x >= 0 and x <= 1),
  y           numeric not null check (y >= 0 and y <= 1),
  w           numeric not null default 0 check (w >= 0 and w <= 1),
  h           numeric not null default 0 check (h >= 0 and h <= 1),
  color       text not null default 'yellow' check (color in ('yellow', 'green', 'pink', 'blue', 'red', 'black')),
  text        text check (text is null or length(text) <= 2000),
  points      jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists idx_book_annotations on public.book_annotations (user_id, chapter_id, page);

-- pen + underline for lesson PDFs too
alter table public.lesson_file_annotations drop constraint if exists lesson_file_annotations_kind_check;
alter table public.lesson_file_annotations add constraint lesson_file_annotations_kind_check
  check (kind in ('highlight', 'note', 'underline', 'pen'));
alter table public.lesson_file_annotations drop constraint if exists lesson_file_annotations_color_check;
alter table public.lesson_file_annotations add constraint lesson_file_annotations_color_check
  check (color in ('yellow', 'green', 'pink', 'blue', 'red', 'black'));
alter table public.lesson_file_annotations add column if not exists points jsonb;

create table if not exists public.reader_state (
  user_id    uuid not null references public.users (id) on delete cascade,
  doc_key    text not null check (doc_key ~ '^(lesson|book):[0-9a-f-]{36}$'),
  last_page  integer not null default 1 check (last_page >= 1),
  bookmarks  integer[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (user_id, doc_key)
);

create table if not exists public.book_offline_keys (
  user_id         uuid not null references public.users (id) on delete cascade,
  chapter_id      uuid not null references public.book_chapters (id) on delete cascade,
  key_b64         text not null,
  created_at      timestamptz not null default now(),
  last_checked_at timestamptz not null default now(),
  primary key (user_id, chapter_id)
);

-- Everything above is read and written by the server only.
alter table public.books               enable row level security;
alter table public.book_chapters       enable row level security;
alter table public.book_purchases      enable row level security;
alter table public.book_chapter_copies enable row level security;
alter table public.book_annotations    enable row level security;
alter table public.reader_state        enable row level security;
alter table public.book_offline_keys   enable row level security;
revoke all on public.books, public.book_chapters, public.book_purchases, public.book_chapter_copies,
  public.book_annotations, public.reader_state, public.book_offline_keys from public, anon, authenticated;

-- private file buckets: chapter PDFs (and the stamped copies), covers
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('book-files', 'book-files', false, 83886080, array['application/pdf'])
on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('book-covers', 'book-covers', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Payments: books next to courses
-- ---------------------------------------------------------------------------
alter table public.payment_events drop constraint if exists payment_events_kind_check;
alter table public.payment_events add constraint payment_events_kind_check
  check (kind in ('course', 'pack', 'subscription', 'book'));
alter table public.payment_events add column if not exists book_id uuid references public.books (id) on delete set null;

alter table public.manual_payments drop constraint if exists manual_payments_kind_check;
alter table public.manual_payments add constraint manual_payments_kind_check
  check (kind in ('course', 'subscription', 'book'));
alter table public.manual_payments add column if not exists book_id uuid references public.books (id) on delete set null;
alter table public.manual_payments add column if not exists book_purchase_id uuid;
create unique index if not exists uq_manual_payments_open_book
  on public.manual_payments (student_id, book_id)
  where kind = 'book' and status in ('awaiting_proof', 'submitted');

alter table public.promo_codes add column if not exists book_ids uuid[];
alter table public.promo_redemptions drop constraint if exists promo_redemptions_kind_check;
alter table public.promo_redemptions add constraint promo_redemptions_kind_check
  check (kind in ('course', 'pack', 'subscription', 'book'));
