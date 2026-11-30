-- ============================================================================
-- 0033_leaderboard_tables.sql
-- Feature 3 (Leaderboard & Student Rankings) — settings, seasons, frozen history.
--
-- ADDITIVE ONLY. Creates 5 new tables and their policies. It does not touch
-- users, qcm_attempts, qcm_attempt_answers, the old leaderboard_view, or any
-- other existing object. Safe to re-run (everything is "if not exists").
--
--   leaderboard_settings         one row: on/off, cross-university ranking, list size
--   leaderboard_seasons          the academic-year periods (label + start + end date)
--   leaderboard_disabled_groups  program years an admin switched OFF (default = on)
--   leaderboard_results          one FROZEN row per finalized (period, group)
--   leaderboard_result_rows      the frozen top 10 of each result (names copied in)
--
-- HISTORY IS IMMUTABLE: triggers refuse any UPDATE / DELETE / TRUNCATE on the
-- two result tables, and no role gets write privileges on them. The only way a
-- result is created is the admin-only function in 0034.
--
-- Run AFTER 0032. Then run 0034.
--
-- ROLLBACK (history is lost only if you had finalized something):
--   drop table if exists public.leaderboard_result_rows, public.leaderboard_results,
--     public.leaderboard_disabled_groups, public.leaderboard_seasons,
--     public.leaderboard_settings;
--   drop function if exists public.leaderboard_block_changes();
--   drop function if exists public.leaderboard_seasons_no_overlap();
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Settings (exactly one row, enforced by the primary key check)
-- ---------------------------------------------------------------------------
create table if not exists public.leaderboard_settings (
  id                        boolean primary key default true,
  enabled                   boolean not null default true,
  cross_university_enabled  boolean not null default false,
  list_size                 integer not null default 50,
  updated_at                timestamptz not null default now(),
  constraint leaderboard_settings_single_row check (id),
  constraint leaderboard_settings_list_size check (list_size between 10 and 100)
);
insert into public.leaderboard_settings (id) values (true) on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 2. Seasons = academic-year periods. Dates are calendar dates in
--    Africa/Algiers; ends_on is INCLUSIVE.
-- ---------------------------------------------------------------------------
create table if not exists public.leaderboard_seasons (
  id          uuid primary key default gen_random_uuid(),
  label       text not null,
  starts_on   date not null,
  ends_on     date not null,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  constraint leaderboard_seasons_label_not_blank check (btrim(label) <> ''),
  constraint leaderboard_seasons_dates check (ends_on > starts_on),
  constraint leaderboard_seasons_label_unique unique (label)
);

create or replace function public.leaderboard_seasons_no_overlap()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.is_active and exists (
    select 1 from public.leaderboard_seasons s
    where s.is_active
      and s.id <> new.id
      and s.starts_on <= new.ends_on
      and s.ends_on   >= new.starts_on
  ) then
    raise exception 'That period overlaps another active academic year.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_leaderboard_seasons_no_overlap on public.leaderboard_seasons;
create trigger trg_leaderboard_seasons_no_overlap
  before insert or update on public.leaderboard_seasons
  for each row execute function public.leaderboard_seasons_no_overlap();

-- Default academic year (admin can edit or add more in the admin page).
insert into public.leaderboard_seasons (label, starts_on, ends_on)
values ('2026/2027', date '2026-09-01', date '2027-08-31')
on conflict (label) do nothing;

-- ---------------------------------------------------------------------------
-- 3. Groups an admin has switched off. No row = the group is on.
--    Plain uuid (no foreign key): the catalog never deletes, and this keeps the
--    table independent of Feature 1's tables.
-- ---------------------------------------------------------------------------
create table if not exists public.leaderboard_disabled_groups (
  program_year_id  uuid primary key,
  created_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 4. Frozen results
-- ---------------------------------------------------------------------------
create table if not exists public.leaderboard_results (
  id               uuid primary key default gen_random_uuid(),
  period_kind      text not null check (period_kind in ('month', 'year')),
  period_label     text not null,
  period_start     timestamptz not null,
  period_end       timestamptz not null,
  scope            text not null check (scope in ('university', 'discipline')),
  group_key        text not null,
  group_label      text not null,
  program_year_id  uuid,
  discipline_id    uuid,
  year_number      smallint,
  participants     integer not null,
  finalized_at     timestamptz not null default now(),
  finalized_by     uuid,
  constraint leaderboard_results_unique unique (period_kind, period_start, scope, group_key)
);
create index if not exists idx_leaderboard_results_finalized
  on public.leaderboard_results (finalized_at desc);

create table if not exists public.leaderboard_result_rows (
  result_id     uuid not null references public.leaderboard_results (id),
  rank          smallint not null,
  user_id       uuid,           -- not exposed to students (column grants below)
  display_name  text not null,  -- copied at finalization so history never changes
  points        integer not null,
  answered      integer not null,
  primary key (result_id, rank)
);
create index if not exists idx_leaderboard_result_rows_user
  on public.leaderboard_result_rows (user_id);

-- ---------------------------------------------------------------------------
-- 5. Immutability
-- ---------------------------------------------------------------------------
create or replace function public.leaderboard_block_changes()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'Finalized leaderboard results cannot be changed or deleted.'
    using errcode = 'insufficient_privilege';
end;
$$;

drop trigger if exists trg_leaderboard_results_frozen on public.leaderboard_results;
create trigger trg_leaderboard_results_frozen
  before update or delete on public.leaderboard_results
  for each row execute function public.leaderboard_block_changes();
drop trigger if exists trg_leaderboard_results_frozen_t on public.leaderboard_results;
create trigger trg_leaderboard_results_frozen_t
  before truncate on public.leaderboard_results
  for each statement execute function public.leaderboard_block_changes();

drop trigger if exists trg_leaderboard_rows_frozen on public.leaderboard_result_rows;
create trigger trg_leaderboard_rows_frozen
  before update or delete on public.leaderboard_result_rows
  for each row execute function public.leaderboard_block_changes();
drop trigger if exists trg_leaderboard_rows_frozen_t on public.leaderboard_result_rows;
create trigger trg_leaderboard_rows_frozen_t
  before truncate on public.leaderboard_result_rows
  for each statement execute function public.leaderboard_block_changes();

-- ---------------------------------------------------------------------------
-- 6. Row Level Security + privileges
-- ---------------------------------------------------------------------------
alter table public.leaderboard_settings        enable row level security;
alter table public.leaderboard_seasons         enable row level security;
alter table public.leaderboard_disabled_groups enable row level security;
alter table public.leaderboard_results         enable row level security;
alter table public.leaderboard_result_rows     enable row level security;

-- Settings / seasons / disabled groups: any signed-in user reads; only
-- admins write (is_super_admin() covers admin + super_admin).
drop policy if exists leaderboard_settings_read on public.leaderboard_settings;
create policy leaderboard_settings_read on public.leaderboard_settings
  for select to authenticated using (true);
drop policy if exists leaderboard_settings_write on public.leaderboard_settings;
create policy leaderboard_settings_write on public.leaderboard_settings
  for update to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists leaderboard_seasons_read on public.leaderboard_seasons;
create policy leaderboard_seasons_read on public.leaderboard_seasons
  for select to authenticated using (true);
drop policy if exists leaderboard_seasons_write on public.leaderboard_seasons;
create policy leaderboard_seasons_write on public.leaderboard_seasons
  for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists leaderboard_disabled_read on public.leaderboard_disabled_groups;
create policy leaderboard_disabled_read on public.leaderboard_disabled_groups
  for select to authenticated using (public.is_super_admin());
drop policy if exists leaderboard_disabled_write on public.leaderboard_disabled_groups;
create policy leaderboard_disabled_write on public.leaderboard_disabled_groups
  for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

-- Results: a student sees only results for THEIR OWN group; admins see all.
drop policy if exists leaderboard_results_read on public.leaderboard_results;
create policy leaderboard_results_read on public.leaderboard_results
  for select to authenticated
  using (
    public.is_super_admin()
    or exists (
      select 1
      from public.student_profiles sp
      join public.program_years py     on py.id = sp.program_year_id
      join public.academic_programs ap on ap.id = py.program_id
      where sp.user_id = auth.uid()
        and (
          (leaderboard_results.scope = 'university'
             and leaderboard_results.program_year_id = sp.program_year_id)
          or (leaderboard_results.scope = 'discipline'
              and leaderboard_results.discipline_id = ap.discipline_id
              and leaderboard_results.year_number   = py.year_number)
        )
    )
  );

drop policy if exists leaderboard_result_rows_read on public.leaderboard_result_rows;
create policy leaderboard_result_rows_read on public.leaderboard_result_rows
  for select to authenticated
  using (exists (select 1 from public.leaderboard_results r where r.id = result_id));

-- No one writes results directly. Rows appear only through the admin function
-- in 0034 (which runs as the table owner).
revoke all on public.leaderboard_results     from anon, authenticated;
revoke all on public.leaderboard_result_rows from anon, authenticated;
grant select on public.leaderboard_results to authenticated;
-- Students may read everything EXCEPT the winner's account id.
grant select (result_id, rank, display_name, points, answered)
  on public.leaderboard_result_rows to authenticated;

revoke all on public.leaderboard_settings        from anon;
revoke all on public.leaderboard_seasons         from anon;
revoke all on public.leaderboard_disabled_groups from anon;
revoke insert, delete, truncate on public.leaderboard_settings from authenticated;

notify pgrst, 'reload schema';

commit;
