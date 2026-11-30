-- ============================================================================
-- 0070_ambassadors.sql
-- Ambassadors (like creator codes):
--  * a student account the admin marks as ambassador gets a link and a code;
--    when a student subscribes to the MCQs through the link the ambassador earns
--    8% of the amount, through the code 6% (the student's price never changes);
--  * prepaid links: the admin gives an ambassador a link holding N subscriptions
--    (e.g. 10 x 1 month); the first N students who open it get one free.
-- Payouts are done by the admin outside the site and recorded here.
-- Nothing in the existing subscription / payment tables is changed.
-- Server only (service key). Safe to run more than once.
-- ============================================================================

create table if not exists public.ambassadors (
  user_id     uuid primary key references public.users(id) on delete cascade,
  code        text not null unique check (code ~ '^[A-Z0-9_-]{3,20}$'),
  link_pct    numeric(5,2) not null default 8 check (link_pct between 0 and 50),
  code_pct    numeric(5,2) not null default 6 check (code_pct between 0 and 50),
  active      boolean not null default true,
  created_by  uuid references public.users(id) on delete set null,
  created_at  timestamptz not null default now()
);

-- which ambassador a student is supporting (set at checkout, valid 30 days)
create table if not exists public.ambassador_attributions (
  student_id    uuid primary key references public.users(id) on delete cascade,
  ambassador_id uuid not null references public.ambassadors(user_id) on delete cascade,
  source        text not null check (source in ('link', 'code')),
  set_at        timestamptz not null default now()
);

-- one row per paid subscription credited to an ambassador
create table if not exists public.ambassador_referrals (
  id               uuid primary key default gen_random_uuid(),
  ambassador_id    uuid not null references public.ambassadors(user_id) on delete cascade,
  student_id       uuid not null references public.users(id) on delete cascade,
  payment_event_id uuid unique references public.payment_events(id) on delete set null,
  source           text not null check (source in ('link', 'code')),
  amount           integer not null check (amount >= 0),        -- what the student paid (DZD)
  pct              numeric(5,2) not null,
  commission       integer not null check (commission >= 0),    -- DZD
  title            text,
  payout_id        uuid,
  created_at       timestamptz not null default now()
);
create index if not exists ambassador_referrals_amb_idx on public.ambassador_referrals (ambassador_id, created_at desc);

create table if not exists public.ambassador_payouts (
  id            uuid primary key default gen_random_uuid(),
  ambassador_id uuid not null references public.ambassadors(user_id) on delete cascade,
  amount        integer not null check (amount > 0),
  note          text check (note is null or char_length(note) <= 500),
  created_by    uuid references public.users(id) on delete set null,
  created_at    timestamptz not null default now()
);
do $$ begin
  alter table public.ambassador_referrals
    add constraint ambassador_referrals_payout_fk foreign key (payout_id) references public.ambassador_payouts(id) on delete set null;
exception when duplicate_object then null; end $$;

-- prepaid links
create table if not exists public.ambassador_grants (
  id            uuid primary key default gen_random_uuid(),
  ambassador_id uuid not null references public.ambassadors(user_id) on delete cascade,
  token         text not null unique check (char_length(token) between 10 and 40),
  duration      text not null check (duration in ('1month', '6months', '1year')),
  seats         integer not null check (seats between 1 and 1000),
  used          integer not null default 0 check (used >= 0),
  active        boolean not null default true,
  expires_at    date,
  note          text check (note is null or char_length(note) <= 300),
  created_by    uuid references public.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  check (used <= seats)
);
create table if not exists public.ambassador_grant_uses (
  grant_id        uuid not null references public.ambassador_grants(id) on delete cascade,
  student_id      uuid not null references public.users(id) on delete cascade,
  subscription_id uuid references public.qcm_subscriptions(id) on delete set null,
  created_at      timestamptz not null default now(),
  primary key (grant_id, student_id)
);

-- take one seat (atomic: two students can't take the last seat together)
create or replace function public.ambassador_take_seat(p_grant uuid, p_student uuid)
returns text language plpgsql security definer set search_path = public as $$
declare g record;
begin
  select * into g from public.ambassador_grants where id = p_grant for update;
  if not found or not g.active then return 'closed'; end if;
  if g.expires_at is not null and g.expires_at < current_date then return 'expired'; end if;
  if exists (select 1 from public.ambassador_grant_uses where grant_id = p_grant and student_id = p_student) then return 'already'; end if;
  if g.used >= g.seats then return 'full'; end if;
  update public.ambassador_grants set used = used + 1 where id = p_grant;
  insert into public.ambassador_grant_uses (grant_id, student_id) values (p_grant, p_student);
  return 'ok';
end;
$$;

-- give the seat back (the subscription could not be created)
create or replace function public.ambassador_return_seat(p_grant uuid, p_student uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.ambassador_grant_uses where grant_id = p_grant and student_id = p_student and subscription_id is null;
  if found then update public.ambassador_grants set used = greatest(used - 1, 0) where id = p_grant; end if;
end;
$$;

alter table public.ambassadors enable row level security;
alter table public.ambassador_attributions enable row level security;
alter table public.ambassador_referrals enable row level security;
alter table public.ambassador_payouts enable row level security;
alter table public.ambassador_grants enable row level security;
alter table public.ambassador_grant_uses enable row level security;
revoke all on public.ambassadors, public.ambassador_attributions, public.ambassador_referrals, public.ambassador_payouts,
  public.ambassador_grants, public.ambassador_grant_uses from public, anon, authenticated;
revoke all on function public.ambassador_take_seat(uuid, uuid) from public, anon, authenticated;
revoke all on function public.ambassador_return_seat(uuid, uuid) from public, anon, authenticated;
grant execute on function public.ambassador_take_seat(uuid, uuid) to service_role;
grant execute on function public.ambassador_return_seat(uuid, uuid) to service_role;
