-- ============================================================================
-- 0016_course_packs.sql
-- Course packs / bundles (Batch B #8): a pack groups several courses sold at
-- one price. Buying a pack enrolls the student in every course it contains.
-- ============================================================================

begin;

create table if not exists public.course_packs (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  description  text,
  price        numeric not null default 0,
  thumbnail_url text,
  is_active    boolean not null default true,
  boost_rank   integer not null default 0,
  created_by   uuid references public.users (id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.course_pack_items (
  pack_id    uuid not null references public.course_packs (id) on delete cascade,
  course_id  uuid not null references public.courses (id) on delete cascade,
  primary key (pack_id, course_id)
);

create index if not exists idx_pack_items_pack on public.course_pack_items (pack_id);

-- RLS: anyone can read active packs; only staff write (via service role on server).
alter table public.course_packs enable row level security;
alter table public.course_pack_items enable row level security;

drop policy if exists "packs_read_active" on public.course_packs;
create policy "packs_read_active" on public.course_packs
  for select using (is_active = true or public.is_staff());

drop policy if exists "pack_items_read" on public.course_pack_items;
create policy "pack_items_read" on public.course_pack_items
  for select using (true);

commit;
