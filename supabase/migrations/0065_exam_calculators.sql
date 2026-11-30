-- 0065_exam_calculators.sql
-- Exam calculators: open to everyone (no account). A student finds his exam, ticks the
-- answers he gave, and sees his mark out of 20 compared with the official correction.
-- Admins add the exams and paste the correction ("1. ABC", "2. BD" ...).
create table if not exists public.exam_calculators (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique,
  title          text not null check (length(btrim(title)) between 2 and 160),
  university     text,
  study_year     text,
  module         text,
  session        text not null default 'ordinaire' check (session in ('ordinaire', 'rattrapage', 'other')),
  exam_year      text,
  kind           text not null default 'mcq' check (kind in ('mcq', 'scq')),
  choices        smallint not null default 5 check (choices between 2 and 8),
  -- one entry per question, in order: the right letters ("ABC"), or "X" for a cancelled question
  answers        text[] not null default '{}',
  status         text not null default 'draft' check (status in ('draft', 'published')),
  uses           integer not null default 0,
  created_by     uuid references public.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists idx_exam_calculators_status on public.exam_calculators (status, updated_at desc);

-- read and written by the server only
alter table public.exam_calculators enable row level security;
revoke all on public.exam_calculators from public, anon, authenticated;
