-- ============================================================================
-- 0009_qcm_subscriptions.sql
-- Clean, dedicated QCM subscription system (Path B):
--   qcm_plans          — a buyable plan: faculty + year + duration + price
--   qcm_subscriptions  — a user's subscription to a plan (status + expiry +
--                        the SlickPay invoice id used to verify payment)
--
-- Durations are honest here: '1month' | '6months' | '1year'.
-- Run AFTER 0007/0008 (faculty + year exist).
-- ============================================================================

begin;

-- Duration enum (honest labels — no "semester" masquerading as 6 months).
do $$
begin
  if not exists (select 1 from pg_type where typname = 'qcm_plan_duration') then
    create type public.qcm_plan_duration as enum ('1month', '6months', '1year');
  end if;
end $$;

-- Subscription status (kept simple + independent of the generic enum).
do $$
begin
  if not exists (select 1 from pg_type where typname = 'qcm_sub_status') then
    create type public.qcm_sub_status as enum ('pending', 'active', 'expired', 'canceled');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Plans
-- ---------------------------------------------------------------------------
create table if not exists public.qcm_plans (
  id          uuid primary key default gen_random_uuid(),
  faculty_id  uuid not null references public.qcm_faculties (id) on delete cascade,
  year_id     uuid not null references public.qcm_years (id) on delete cascade,
  duration    public.qcm_plan_duration not null,
  price       numeric(10,2) not null,           -- in DZD
  is_active   boolean not null default true,
  created_by  uuid references public.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (faculty_id, year_id, duration)         -- one price per faculty/year/duration
);

-- ---------------------------------------------------------------------------
-- Subscriptions
-- ---------------------------------------------------------------------------
create table if not exists public.qcm_subscriptions (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references public.users (id) on delete cascade,
  plan_id             uuid not null references public.qcm_plans (id) on delete restrict,
  faculty_id          uuid not null references public.qcm_faculties (id) on delete cascade,
  year_id             uuid not null references public.qcm_years (id) on delete cascade,
  status              public.qcm_sub_status not null default 'pending',
  slickpay_invoice_id text,                      -- for payment verification
  amount              numeric(10,2) not null,
  starts_at           timestamptz,
  expires_at          timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists idx_qcm_plans_faculty_year on public.qcm_plans (faculty_id, year_id);
create index if not exists idx_qcm_subs_user           on public.qcm_subscriptions (user_id);
create index if not exists idx_qcm_subs_lookup         on public.qcm_subscriptions (user_id, faculty_id, year_id, status);

-- updated_at triggers
do $$
begin
  if exists (select 1 from pg_proc where proname = 'set_updated_at') then
    drop trigger if exists trg_qcm_plans_updated on public.qcm_plans;
    create trigger trg_qcm_plans_updated before update on public.qcm_plans
      for each row execute function public.set_updated_at();

    drop trigger if exists trg_qcm_subs_updated on public.qcm_subscriptions;
    create trigger trg_qcm_subs_updated before update on public.qcm_subscriptions
      for each row execute function public.set_updated_at();
  end if;
end $$;

commit;
