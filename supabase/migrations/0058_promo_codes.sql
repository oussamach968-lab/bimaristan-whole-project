-- 0058: Promo codes for courses, packs and MCQ subscriptions.
--
-- What this adds (no existing table is changed):
--   * promo_codes       : the codes the super admin creates — percent or fixed amount,
--                         what they apply to (courses / packs / subscriptions, all or a
--                         chosen list), start and end date, how many uses in total,
--                         once per student or not, on/off.
--   * promo_redemptions : each use of a code. A use is "pending" while the student pays
--                         by card or BaridiMob/CCP, "used" once the payment is confirmed
--                         (wallet payments are "used" straight away), "cancelled" if the
--                         payment never happens. It keeps the price before, the discount
--                         and the price paid. Its key is the same as the payment's key in
--                         payment_events, so reports can show which code was used.
--
-- Safe to run more than once.
--
-- Rollback (only if needed):
--   drop table if exists public.promo_redemptions;
--   drop table if exists public.promo_codes;

create table if not exists public.promo_codes (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique check (code ~ '^[A-Z0-9_-]{3,30}$'),
  kind             text not null check (kind in ('percent', 'fixed')),
  value            numeric not null check (value > 0),
  applies_to       text[] not null default array['course', 'pack', 'subscription']::text[],
  course_ids       uuid[],
  pack_ids         uuid[],
  plan_ids         uuid[],
  starts_at        timestamptz,
  expires_at       timestamptz,
  max_uses         int check (max_uses is null or max_uses > 0),
  once_per_student boolean not null default true,
  active           boolean not null default true,
  note             text,
  created_by       uuid references public.users (id) on delete set null,
  created_at       timestamptz not null default now(),
  constraint promo_percent_max check (kind <> 'percent' or value <= 100)
);

create table if not exists public.promo_redemptions (
  id               uuid primary key default gen_random_uuid(),
  promo_code_id    uuid not null references public.promo_codes (id) on delete cascade,
  student_id       uuid not null references public.users (id) on delete cascade,
  kind             text not null check (kind in ('course', 'pack', 'subscription')),
  ref_id           uuid,
  title            text,
  method           text not null,
  status           text not null default 'pending' check (status in ('pending', 'used', 'cancelled')),
  original_amount  numeric not null,
  discount         numeric not null,
  final_amount     numeric not null,
  dedupe_key       text not null unique,
  created_at       timestamptz not null default now(),
  used_at          timestamptz
);
create index if not exists idx_promo_redemptions_code on public.promo_redemptions (promo_code_id, status, created_at desc);
create index if not exists idx_promo_redemptions_student on public.promo_redemptions (student_id, promo_code_id, status);

alter table public.promo_codes enable row level security;
alter table public.promo_redemptions enable row level security;
revoke all on public.promo_codes from public, anon, authenticated;
revoke all on public.promo_redemptions from public, anon, authenticated;
