-- ============================================================================
-- 0054_manual_payments.sql
-- BaridiMob / CCP payments (the student pays by hand and sends a proof photo;
-- the instructor / faculty responsible checks it and clicks "Paid").
--
-- SlickPay and the wallet keep working exactly as before. This file only ADDS:
--   * staff_payment_accounts : the BaridiMob / CCP account of each instructor / admin
--   * faculty_admins         : which admin is responsible for which faculty
--   * manual_payments        : every BaridiMob / CCP payment request (and its proof)
--   * courses.payment_methods: which payment ways an instructor allows for a course
--   * a private storage bucket "payment-proofs" for the proof photos
--
-- Nothing that already exists is changed, except that every course gets the new
-- column payment_methods (all existing courses keep: slickpay, wallet and manual).
-- The MCQ subscription tables are only READ here; a subscription is created only
-- when somebody clicks "Paid" (same row the wallet payment creates).
--
-- All three new tables are reachable only from the website server (the browser
-- can not read or change them), so nobody can see another person's account
-- numbers or proofs by calling the database directly.
--
-- Safe to run more than once.
--
-- Rollback (only if ever needed):
--   drop table if exists public.manual_payments;
--   drop table if exists public.faculty_admins;
--   drop table if exists public.staff_payment_accounts;
--   alter table public.courses drop column if exists payment_methods;
-- ============================================================================

alter table public.courses
  add column if not exists payment_methods text[] not null default array['slickpay','manual','wallet']::text[];

-- -- one BaridiMob / CCP account per staff member ---------------------------------
create table if not exists public.staff_payment_accounts (
  user_id        uuid primary key references public.users (id) on delete cascade,
  holder_name    text not null,
  baridimob_rip  text,            -- the 20-digit RIP shown in the BaridiMob app
  ccp_number     text,            -- CCP account number
  ccp_key        text,            -- the 2-digit CCP key (clé)
  updated_at     timestamptz not null default now(),
  constraint staff_pay_acct_has_one check (
    baridimob_rip is not null or (ccp_number is not null and ccp_key is not null)
  )
);

-- -- who is responsible for which faculty -----------------------------------------
create table if not exists public.faculty_admins (
  faculty_id  uuid not null references public.qcm_faculties (id) on delete cascade,
  user_id     uuid not null references public.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (faculty_id, user_id)
);
create index if not exists idx_faculty_admins_user on public.faculty_admins (user_id);

-- -- BaridiMob / CCP payment requests ---------------------------------------------
create table if not exists public.manual_payments (
  id                  uuid primary key default gen_random_uuid(),
  kind                text not null check (kind in ('course', 'subscription')),
  method              text not null check (method in ('baridimob', 'ccp')),
  status              text not null default 'awaiting_proof'
                      check (status in ('awaiting_proof', 'submitted', 'approved', 'rejected', 'expired', 'cancelled')),
  student_id          uuid not null references public.users (id) on delete cascade,
  amount              numeric not null check (amount > 0),
  title               text not null,                 -- what was bought, as the student saw it
  course_id           uuid references public.courses (id) on delete set null,
  course_plan         text check (course_plan in ('exam', 'yearly', 'lifetime')),
  qcm_plan_id         uuid references public.qcm_plans (id) on delete set null,
  faculty_id          uuid references public.qcm_faculties (id) on delete set null,
  year_id             uuid,
  payee_id            uuid references public.users (id) on delete set null,
  payee_holder        text not null,                 -- the account the student was told to pay
  payee_account       text not null,
  expires_at          timestamptz not null,          -- deadline to send the proof (20 min / 24 h)
  proof_path          text,
  proof_submitted_at  timestamptz,
  reviewed_by         uuid references public.users (id) on delete set null,
  reviewed_at         timestamptz,
  reject_reason       text,
  enrollment_id       uuid,
  subscription_id     uuid,
  created_at          timestamptz not null default now()
);

create index if not exists idx_manual_payments_student on public.manual_payments (student_id, created_at desc);
create index if not exists idx_manual_payments_payee   on public.manual_payments (payee_id, status);
create index if not exists idx_manual_payments_faculty on public.manual_payments (faculty_id, status);
create index if not exists idx_manual_payments_status  on public.manual_payments (status, created_at desc);

-- a student can have only one open request per course, and one open subscription request
create unique index if not exists uq_manual_payments_open_course
  on public.manual_payments (student_id, course_id)
  where kind = 'course' and status in ('awaiting_proof', 'submitted');
create unique index if not exists uq_manual_payments_open_sub
  on public.manual_payments (student_id)
  where kind = 'subscription' and status in ('awaiting_proof', 'submitted');

alter table public.staff_payment_accounts enable row level security;
alter table public.faculty_admins         enable row level security;
alter table public.manual_payments        enable row level security;
revoke all on public.staff_payment_accounts from anon, authenticated;
revoke all on public.faculty_admins         from anon, authenticated;
revoke all on public.manual_payments        from anon, authenticated;

-- -- private bucket for the proof photos ---------------------------------------------
insert into storage.buckets (id, name, public)
values ('payment-proofs', 'payment-proofs', false)
on conflict (id) do nothing;
