-- 0059: Instructor payouts — commission per instructor, who owes whom, and the
-- "Demand payment" flow.
--
-- How the money moves:
--   * BaridiMob / CCP: the student pays the instructor directly, so the instructor
--     owes Bimaristan its commission on that sale.
--   * Wallet / SlickPay: Bimaristan receives the money, so it owes the instructor
--     his share (sale minus commission).
--   The balance is worked out from the confirmed payments (payment_events) and the
--   settlements below.
--
-- What this adds:
--   * instructor_terms        : Bimaristan's commission (%) for each instructor
--                               (no row = the default, 30%)
--   * payment_events.platform_percent : the commission in force when each payment
--                               was confirmed, so changing it later never rewrites history
--   * instructor_settlements  : money sent between Bimaristan and an instructor:
--       to_platform  — the super admin asks ("Demand payment"), the instructor says
--                      he sent it (with a reference / photo), the super admin confirms
--       to_instructor— the super admin records a payment he made to the instructor
--   * a private storage bucket "settlement-proofs" for the photos
--
-- Safe to run more than once.
--
-- Rollback (only if needed):
--   drop table if exists public.instructor_settlements;
--   drop table if exists public.instructor_terms;
--   alter table public.payment_events drop column if exists platform_percent;

create table if not exists public.instructor_terms (
  user_id          uuid primary key references public.users (id) on delete cascade,
  platform_percent numeric not null check (platform_percent >= 0 and platform_percent <= 100),
  updated_by       uuid references public.users (id) on delete set null,
  updated_at       timestamptz not null default now()
);

alter table public.payment_events add column if not exists platform_percent numeric;

create table if not exists public.instructor_settlements (
  id             uuid primary key default gen_random_uuid(),
  instructor_id  uuid not null references public.users (id) on delete cascade,
  direction      text not null check (direction in ('to_platform', 'to_instructor')),
  amount         numeric not null check (amount > 0),
  status         text not null default 'requested' check (status in ('requested', 'sent', 'confirmed', 'cancelled')),
  note           text,
  requested_by   uuid references public.users (id) on delete set null,
  requested_at   timestamptz not null default now(),
  pay_to_holder  text,
  pay_to_account text,
  sent_reference text,
  proof_path     text,
  sent_at        timestamptz,
  confirmed_by   uuid references public.users (id) on delete set null,
  confirmed_at   timestamptz
);
create index if not exists idx_settlements_instructor on public.instructor_settlements (instructor_id, requested_at desc);
-- only one open request (asked or sent, not yet confirmed) per instructor
create unique index if not exists uq_settlement_open on public.instructor_settlements (instructor_id)
  where direction = 'to_platform' and status in ('requested', 'sent');

alter table public.instructor_terms enable row level security;
alter table public.instructor_settlements enable row level security;
revoke all on public.instructor_terms from public, anon, authenticated;
revoke all on public.instructor_settlements from public, anon, authenticated;

insert into storage.buckets (id, name, public)
values ('settlement-proofs', 'settlement-proofs', false)
on conflict (id) do nothing;
