-- ============================================================================
-- 0018_cart.sql
-- Database-backed shopping cart so a student's cart persists across devices.
-- One row per (student, course). Checkout enrolls in all and clears the rows.
-- ============================================================================

begin;

create table if not exists public.cart_items (
  user_id    uuid not null references public.users (id) on delete cascade,
  course_id  uuid not null references public.courses (id) on delete cascade,
  added_at   timestamptz not null default now(),
  primary key (user_id, course_id)
);

create index if not exists idx_cart_items_user on public.cart_items (user_id);

alter table public.cart_items enable row level security;

-- A user can only see and manage their own cart.
drop policy if exists "cart_own_select" on public.cart_items;
create policy "cart_own_select" on public.cart_items
  for select using (user_id = auth.uid());

drop policy if exists "cart_own_insert" on public.cart_items;
create policy "cart_own_insert" on public.cart_items
  for insert with check (user_id = auth.uid());

drop policy if exists "cart_own_delete" on public.cart_items;
create policy "cart_own_delete" on public.cart_items
  for delete using (user_id = auth.uid());

commit;
