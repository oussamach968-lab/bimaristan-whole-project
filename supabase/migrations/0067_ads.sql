-- 0067_ads.sql
-- Ad banners that the admin adds (the advertiser pays outside the site).
-- Shown on the student dashboard and the public exam calculator pages.
create table if not exists public.ads (
  id uuid primary key default gen_random_uuid(),
  advertiser text not null check (char_length(btrim(advertiser)) between 1 and 120),
  title text check (title is null or char_length(title) <= 160),          -- alt text / caption
  link_url text not null check (link_url ~* '^https?://' and char_length(link_url) <= 1000),
  placements text[] not null default '{dashboard}'
    check (placements <@ array['dashboard', 'exam_calculator']::text[] and cardinality(placements) >= 1),
  image_path text,            -- wide picture (computer)
  image_mobile_path text,     -- optional picture for phones
  starts_at date,
  ends_at date,
  active boolean not null default true,
  views integer not null default 0,
  clicks integer not null default 0,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at >= starts_at)
);
create index if not exists ads_active_idx on public.ads (active);

-- server only (the site reads and writes it with the service key)
alter table public.ads enable row level security;
revoke all on public.ads from public, anon, authenticated;

-- count a view or a click (one statement, safe when many people see the ad at once)
create or replace function public.ad_count(p_id uuid, p_kind text)
returns void
language sql
security definer
set search_path = public
as $$
  update public.ads
     set views  = views  + case when p_kind = 'view'  then 1 else 0 end,
         clicks = clicks + case when p_kind = 'click' then 1 else 0 end
   where id = p_id;
$$;
revoke all on function public.ad_count(uuid, text) from public, anon, authenticated;
grant execute on function public.ad_count(uuid, text) to service_role;

-- private bucket for the ad pictures (served through the site)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ad-images', 'ad-images', false, 3145728, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;
