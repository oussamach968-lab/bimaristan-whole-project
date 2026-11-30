-- ============================================================================
-- 0020_user_devices.sql
-- Tracks the browsers/sessions a student is logged in on, to enforce a
-- 2-device limit. A "device" is identified by a random id stored in an
-- httpOnly cookie on that browser. Staff are exempt (enforced in app code).
-- ============================================================================

begin;

create table if not exists public.user_devices (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.users (id) on delete cascade,
  device_id    text not null,
  label        text,
  last_seen_at timestamptz not null default now(),
  created_at   timestamptz not null default now(),
  unique (user_id, device_id)
);

create index if not exists idx_user_devices_user on public.user_devices (user_id);

alter table public.user_devices enable row level security;

-- A user can see their own devices; staff can see/manage all.
drop policy if exists "devices_select" on public.user_devices;
create policy "devices_select" on public.user_devices
  for select using (user_id = auth.uid() or public.is_staff());

drop policy if exists "devices_delete" on public.user_devices;
create policy "devices_delete" on public.user_devices
  for delete using (user_id = auth.uid() or public.is_staff());

commit;
