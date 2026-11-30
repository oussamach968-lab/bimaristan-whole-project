-- ============================================================================
-- 0072_points_packs_bookmarks.sql
--   1. Ebook packs        : several ebooks sold together at one price
--   2. Study points       : earned by answering MCQs, turned into a personal
--                           discount code for the MCQ subscription
--   3. Public changelog   : posts written by the admin (the automatic lines are
--                           counted from existing tables, nothing to store)
--   4. Bookmarks          : questions a student saves to review later
--
-- Additive only. Safe to run more than once.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Ebook packs
-- ---------------------------------------------------------------------------
create table if not exists public.book_packs (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (length(btrim(title)) between 2 and 160),
  slug        text not null unique,
  description text check (description is null or length(description) <= 3000),
  price       numeric not null check (price >= 0),
  plan        text not null default 'lifetime' check (plan in ('exam', 'yearly', 'lifetime')),
  is_active   boolean not null default true,
  created_by  uuid references public.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.book_pack_items (
  pack_id    uuid not null references public.book_packs (id) on delete cascade,
  book_id    uuid not null references public.books (id) on delete cascade,
  sort_order integer not null default 0,
  primary key (pack_id, book_id)
);
create index if not exists idx_book_pack_items_book on public.book_pack_items (book_id);

-- A card payment waiting for SlickPay (wallet payments open the books straight away).
create table if not exists public.book_pack_orders (
  id                  uuid primary key default gen_random_uuid(),
  pack_id             uuid not null references public.book_packs (id) on delete cascade,
  student_id          uuid not null references public.users (id) on delete cascade,
  amount              numeric not null check (amount >= 0),
  method              text not null check (method in ('wallet', 'slickpay')),
  status              text not null default 'pending' check (status in ('pending', 'paid')),
  slickpay_invoice_id text,
  paid_at             timestamptz,
  created_at          timestamptz not null default now()
);
create index if not exists idx_book_pack_orders_student on public.book_pack_orders (student_id, created_at desc);

alter table public.book_packs       enable row level security;
alter table public.book_pack_items  enable row level security;
alter table public.book_pack_orders enable row level security;
-- No policies: the server reads and writes these with the service key.
revoke all on public.book_packs, public.book_pack_items, public.book_pack_orders from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Study points
-- ---------------------------------------------------------------------------
-- Only answers given after this date earn points (no surprise balances from the past).
insert into public.site_settings (key, value)
values ('study_points_start', to_jsonb(now()))
on conflict (key) do nothing;

-- A discount code can be personal: only its owner can use it.
alter table public.promo_codes add column if not exists owner_id uuid references public.users (id) on delete cascade;

create table if not exists public.study_point_spends (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.users (id) on delete cascade,
  points        integer not null check (points > 0),
  percent       integer not null check (percent between 1 and 100),
  promo_code_id uuid not null references public.promo_codes (id) on delete cascade,
  created_at    timestamptz not null default now()
);
create index if not exists idx_study_point_spends_user on public.study_point_spends (user_id, created_at desc);
alter table public.study_point_spends enable row level security;
revoke all on public.study_point_spends from anon, authenticated;

-- Points per day: each question counts once a day at its best score
-- (1 fully right, 0.5 partly right, 0 otherwise), at most 200 points a day.
create or replace function public.study_points_daily(p_user uuid)
returns table (day date, points numeric)
language sql
stable
security definer
set search_path = public
as $$
  with start as (
    select coalesce((select (value #>> '{}')::timestamptz from public.site_settings where key = 'study_points_start'), now()) as t
  ),
  resp as (
    select ans.attempt_id, ans.question_id,
           (coalesce(ans.answered_at, a.submitted_at) at time zone 'Africa/Algiers')::date as day
    from public.qcm_attempts a
    join public.qcm_attempt_answers ans on ans.attempt_id = a.id
    where a.user_id = p_user
      and a.status = 'submitted'
      and coalesce(ans.answered_at, a.submitted_at) >= (select t from start)
  ),
  counted as (
    select r.day, r.question_id,
      (select count(*) from public.qcm_options o where o.question_id = r.question_id and o.is_correct) as n_right,
      (select count(*) from public.qcm_attempt_selected_options s
         join public.qcm_options o on o.id = s.option_id and o.question_id = r.question_id
        where s.attempt_id = r.attempt_id and s.question_id = r.question_id and o.is_correct) as picked_right,
      (select count(*) from public.qcm_attempt_selected_options s
        where s.attempt_id = r.attempt_id and s.question_id = r.question_id
          and not exists (select 1 from public.qcm_options o
                          where o.id = s.option_id and o.question_id = r.question_id and o.is_correct)) as picked_wrong
    from resp r
  ),
  graded as (
    select day, question_id,
      case
        when n_right > 0 and picked_wrong = 0 and picked_right = n_right then 1.0
        when n_right > 0 and picked_wrong = 0 and picked_right > 0       then 0.5
        else 0.0
      end::numeric as score
    from counted
  ),
  per_q as (
    select day, question_id, max(score) as best from graded group by day, question_id
  )
  select day, least(200, sum(best))::numeric as points
  from per_q
  group by day;
$$;

-- What the student has: earned, spent, available, today's progress.
create or replace function public.study_points_summary()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with me as (select auth.uid() as id),
  daily as (select * from public.study_points_daily((select id from me))),
  spent as (
    -- a code that expired without being used gives its points back
    select coalesce(sum(s.points), 0) as n
    from public.study_point_spends s
    join public.promo_codes p on p.id = s.promo_code_id
    where s.user_id = (select id from me)
      and not (
        p.expires_at is not null and p.expires_at <= now()
        and not exists (select 1 from public.promo_redemptions r where r.promo_code_id = p.id and r.status = 'used')
      )
  )
  select jsonb_build_object(
    'earned',  coalesce((select sum(points) from daily), 0),
    'today',   coalesce((select points from daily where day = (now() at time zone 'Africa/Algiers')::date), 0),
    'spent',   (select n from spent),
    'balance', floor(coalesce((select sum(points) from daily), 0) - (select n from spent)),
    'cap',     200
  )
  where (select id from me) is not null;
$$;

-- Turn points into a personal code: 1000 = 5%, 2000 = 10%, 3000 = 15%, 4000 = 20%.
create or replace function public.study_points_redeem(p_points integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  v_pct  integer;
  v_bal  numeric;
  v_code text;
  v_id   uuid;
  v_try  integer := 0;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'Please sign in.'); end if;
  v_pct := case p_points when 1000 then 5 when 2000 then 10 when 3000 then 15 when 4000 then 20 else null end;
  if v_pct is null then return jsonb_build_object('ok', false, 'error', 'Choose a discount.'); end if;

  -- one redemption at a time per student
  perform pg_advisory_xact_lock(hashtext('study_points:' || v_uid::text));

  -- only one unused code at a time
  if exists (
    select 1 from public.study_point_spends s
    join public.promo_codes p on p.id = s.promo_code_id
    where s.user_id = v_uid and p.active
      and (p.expires_at is null or p.expires_at > now())
      and not exists (select 1 from public.promo_redemptions r where r.promo_code_id = p.id and r.status = 'used')
  ) then
    return jsonb_build_object('ok', false, 'error', 'You already have a discount code waiting. Use it first.');
  end if;

  select (public.study_points_summary() ->> 'balance')::numeric into v_bal;
  if coalesce(v_bal, 0) < p_points then
    return jsonb_build_object('ok', false, 'error', 'Not enough points yet.');
  end if;

  loop
    v_try := v_try + 1;
    v_code := 'PTS-' || upper(substr(md5(random()::text || clock_timestamp()::text || v_uid::text), 1, 6));
    exit when length(v_code) = 10 and not exists (select 1 from public.promo_codes where code = v_code);
    if v_try > 20 then return jsonb_build_object('ok', false, 'error', 'Please try again.'); end if;
  end loop;

  insert into public.promo_codes (code, kind, value, applies_to, max_uses, once_per_student, active, expires_at, note, owner_id)
  values (v_code, 'percent', v_pct, array['subscription'], 1, true, true, now() + interval '60 days', 'Study points', v_uid)
  returning id into v_id;

  insert into public.study_point_spends (user_id, points, percent, promo_code_id)
  values (v_uid, p_points, v_pct, v_id);

  return jsonb_build_object('ok', true, 'code', v_code, 'percent', v_pct, 'expires_at', now() + interval '60 days');
end;
$$;

revoke all on function public.study_points_daily(uuid) from public, anon, authenticated;
revoke all on function public.study_points_summary() from public, anon;
grant execute on function public.study_points_summary() to authenticated;
revoke all on function public.study_points_redeem(integer) from public, anon;
grant execute on function public.study_points_redeem(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Changelog posts (the admin writes them; everybody can read the page)
-- ---------------------------------------------------------------------------
create table if not exists public.changelog_posts (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (length(btrim(title)) between 2 and 160),
  body         text check (body is null or length(body) <= 4000),
  published_at timestamptz not null default now(),
  created_by   uuid references public.users (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists idx_changelog_posts_date on public.changelog_posts (published_at desc);
alter table public.changelog_posts enable row level security;
revoke all on public.changelog_posts from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Bookmarks (each student sees and changes only his own)
-- ---------------------------------------------------------------------------
create table if not exists public.qcm_bookmarks (
  user_id     uuid not null references public.users (id) on delete cascade,
  question_id uuid not null references public.qcm_questions (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, question_id)
);
create index if not exists idx_qcm_bookmarks_user on public.qcm_bookmarks (user_id, created_at desc);
alter table public.qcm_bookmarks enable row level security;

drop policy if exists "bookmarks_own_select" on public.qcm_bookmarks;
create policy "bookmarks_own_select" on public.qcm_bookmarks for select to authenticated using (user_id = auth.uid());
drop policy if exists "bookmarks_own_insert" on public.qcm_bookmarks;
create policy "bookmarks_own_insert" on public.qcm_bookmarks for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "bookmarks_own_delete" on public.qcm_bookmarks;
create policy "bookmarks_own_delete" on public.qcm_bookmarks for delete to authenticated using (user_id = auth.uid());
grant select, insert, delete on public.qcm_bookmarks to authenticated;

notify pgrst, 'reload schema';

commit;
