-- ============================================================================
-- 0069_b2b.sql
-- "For businesses" page (public, no account): instructors, ebook authors,
-- advertisers and academies send a request; the admin handles it.
-- Promote-your-business days: the admin opens days (normal or exam day) on a
-- calendar; a request holds its days while pending, and they are taken once
-- accepted. Refused / cancelled requests free their days.
-- Also: one setting for how long each ad stays before the next one.
-- Server only (the site uses the service key). Safe to run more than once.
-- ============================================================================

create table if not exists public.b2b_requests (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null check (kind in ('instructor', 'ebook', 'promote', 'academy')),
  full_name       text not null check (char_length(btrim(full_name)) between 2 and 120),
  email           text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 200),
  phone           text not null check (char_length(phone) between 6 and 30),
  wilaya          text not null check (char_length(wilaya) between 2 and 60),
  business_type   text not null check (char_length(btrim(business_type)) between 2 and 120),
  socials         text not null check (char_length(btrim(socials)) between 3 and 600),   -- business pages / website
  messenger       text not null check (char_length(btrim(messenger)) between 3 and 200),  -- personal Telegram / WhatsApp
  message         text check (message is null or char_length(message) <= 2000),
  quantity        integer check (quantity is null or quantity between 1 and 500),      -- courses / ebooks
  days            date[],                                                              -- promote: chosen days
  estimated_price integer not null default 0 check (estimated_price >= 0),            -- DZD, from the price list
  status          text not null default 'pending' check (status in ('pending', 'accepted', 'paid', 'refused', 'cancelled')),
  admin_note      text check (admin_note is null or char_length(admin_note) <= 2000),
  handled_by      uuid references public.users(id) on delete set null,
  handled_at      timestamptz,
  ip_hash         text,
  created_at      timestamptz not null default now()
);
create index if not exists b2b_requests_status_idx on public.b2b_requests (status, created_at desc);
create index if not exists b2b_requests_email_idx on public.b2b_requests (lower(email), created_at desc);

-- days the admin opens for advertising
create table if not exists public.promo_days (
  day        date primary key,
  is_exam    boolean not null default false,  -- exam days cost more (students use the exam calculator)
  created_at timestamptz not null default now()
);

-- one request per day (held while pending, kept once accepted / paid)
create table if not exists public.promo_day_holds (
  day        date primary key references public.promo_days(day) on delete cascade,
  request_id uuid not null references public.b2b_requests(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists promo_day_holds_request_idx on public.promo_day_holds (request_id);

-- refused / cancelled -> the days are free again
create or replace function public.b2b_free_days()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('refused', 'cancelled') and old.status not in ('refused', 'cancelled') then
    delete from public.promo_day_holds where request_id = new.id;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_b2b_free_days on public.b2b_requests;
create trigger trg_b2b_free_days after update of status on public.b2b_requests
  for each row execute function public.b2b_free_days();

-- small key/value settings (ad loop seconds, …)
create table if not exists public.site_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.site_settings (key, value) values ('ad_rotate_seconds', '6'::jsonb) on conflict (key) do nothing;

alter table public.b2b_requests enable row level security;
alter table public.promo_days enable row level security;
alter table public.promo_day_holds enable row level security;
alter table public.site_settings enable row level security;
revoke all on public.b2b_requests, public.promo_days, public.promo_day_holds, public.site_settings from public, anon, authenticated;
revoke all on function public.b2b_free_days() from public, anon, authenticated;
