-- 0060: Protected course PDFs — a copy stamped with each student's email, and the
-- student's highlights and notes on the pages.
--
-- What this adds:
--   * lesson_file_copies       : the stamped copy made for each student (made once,
--                                the first time he opens the file; kept in the private
--                                "lesson-files" bucket under wm/<file>/<student>.pdf)
--   * lesson_file_annotations  : a student's highlights and notes on a PDF page
--                                (private to him; positions are stored as fractions of
--                                the page so they fit any screen size)
--
-- Safe to run more than once.
--
-- Rollback (only if needed):
--   drop table if exists public.lesson_file_annotations;
--   drop table if exists public.lesson_file_copies;

create table if not exists public.lesson_file_copies (
  file_id     uuid not null references public.lesson_files (id) on delete cascade,
  user_id     uuid not null references public.users (id) on delete cascade,
  path        text not null,
  created_at  timestamptz not null default now(),
  primary key (file_id, user_id)
);

create table if not exists public.lesson_file_annotations (
  id          uuid primary key default gen_random_uuid(),
  file_id     uuid not null references public.lesson_files (id) on delete cascade,
  user_id     uuid not null references public.users (id) on delete cascade,
  page        int not null check (page >= 1),
  kind        text not null check (kind in ('highlight', 'note')),
  x           numeric not null check (x >= 0 and x <= 1),
  y           numeric not null check (y >= 0 and y <= 1),
  w           numeric not null default 0 check (w >= 0 and w <= 1),
  h           numeric not null default 0 check (h >= 0 and h <= 1),
  color       text not null default 'yellow' check (color in ('yellow', 'green', 'pink', 'blue')),
  text        text check (text is null or length(text) <= 2000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists idx_file_annotations on public.lesson_file_annotations (user_id, file_id, page);

alter table public.lesson_file_copies enable row level security;
alter table public.lesson_file_annotations enable row level security;
revoke all on public.lesson_file_copies from public, anon, authenticated;
revoke all on public.lesson_file_annotations from public, anon, authenticated;
