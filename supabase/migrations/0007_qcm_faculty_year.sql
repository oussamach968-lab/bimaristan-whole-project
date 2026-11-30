-- ============================================================================
-- 0007_qcm_faculty_year.sql
-- Adds Faculty + Year scoping ABOVE the existing QCM hierarchy:
--   Faculty -> Year -> Unit -> Specialty -> Lesson -> Question
--
-- Each faculty has its OWN years. Units now belong to a year.
-- Admin manages faculties & years (no hardcoding).
--
-- Run AFTER 0005/0006. Starting fresh on units is fine (you're still adding
-- content), so we make unit.year_id required after clearing any unit rows.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Faculties (e.g. Médecine, Médecine Dentaire)
-- ---------------------------------------------------------------------------
create table if not exists public.qcm_faculties (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  sort_order  int  not null default 0,
  is_active   boolean not null default true,
  created_by  uuid references public.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. Years — each belongs to a faculty (so each faculty has its own years)
-- ---------------------------------------------------------------------------
create table if not exists public.qcm_years (
  id          uuid primary key default gen_random_uuid(),
  faculty_id  uuid not null references public.qcm_faculties (id) on delete cascade,
  label       text not null,           -- e.g. "2ème année"
  year_number smallint,                -- optional numeric (2, 3…)
  sort_order  int  not null default 0,
  is_active   boolean not null default true,
  created_by  uuid references public.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 3. Link units to a year. Clear existing units first (still building content),
--    then make year_id required so every new unit sits under a faculty+year.
-- ---------------------------------------------------------------------------
delete from public.qcm_attempt_selected_options;
delete from public.qcm_attempt_answers;
delete from public.qcm_attempts;
delete from public.qcm_options;
delete from public.qcm_questions;
delete from public.qcm_lessons;
delete from public.qcm_modules;
delete from public.qcm_units;

alter table public.qcm_units
  add column if not exists year_id uuid references public.qcm_years (id) on delete cascade;

alter table public.qcm_units
  alter column year_id set not null;

-- ---------------------------------------------------------------------------
-- 4. Indexes
-- ---------------------------------------------------------------------------
create index if not exists idx_qcm_years_faculty on public.qcm_years (faculty_id);
create index if not exists idx_qcm_units_year     on public.qcm_units (year_id);

-- ---------------------------------------------------------------------------
-- 5. updated_at triggers (if the project's helper exists)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_proc where proname = 'set_updated_at') then
    drop trigger if exists trg_qcm_faculties_updated on public.qcm_faculties;
    create trigger trg_qcm_faculties_updated before update on public.qcm_faculties
      for each row execute function public.set_updated_at();

    drop trigger if exists trg_qcm_years_updated on public.qcm_years;
    create trigger trg_qcm_years_updated before update on public.qcm_years
      for each row execute function public.set_updated_at();
  end if;
end $$;

commit;
