-- ============================================================================
-- 0029_academic_catalog.sql
-- Feature 1 (Academic Profile & Onboarding) — catalog tables.
--
-- ADDITIVE ONLY. Creates 4 new tables. Does not touch any existing table,
-- row, policy or function. Safe to run once; re-running is harmless
-- (everything is "if not exists" / "drop policy if exists").
--
--   academic_disciplines  Medicine, Dentistry, Pharmacy ... (admin-managed)
--   universities          Constantine, Sétif ...            (admin-managed)
--   academic_programs     a discipline at a university; OPTIONALLY points to
--                         the existing qcm_faculties row that holds its content
--   program_years         the years of a program; OPTIONALLY points to the
--                         existing qcm_years row that holds its content
--
-- Nothing here copies, moves or changes QCM content. The links are plain
-- pointers ("on delete set null") so removing/renaming content never fails
-- because of this feature, and the catalog never blocks the QCM admin screens.
--
-- No deletes anywhere: "on delete restrict" between catalog tables, and the
-- admin UI only toggles is_active.
--
-- ROLLBACK (only if nothing depends on it yet — see 0030 down notes):
--   drop table public.program_years, public.academic_programs,
--              public.universities, public.academic_disciplines;
-- Run AFTER 0028.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------
create table if not exists public.academic_disciplines (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  slug        text not null,
  sort_order  int  not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint academic_disciplines_name_not_blank check (btrim(name) <> ''),
  constraint academic_disciplines_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
create unique index if not exists uq_academic_disciplines_slug
  on public.academic_disciplines (slug);
create unique index if not exists uq_academic_disciplines_name
  on public.academic_disciplines (lower(btrim(name)));

create table if not exists public.universities (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  city        text,
  sort_order  int  not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint universities_name_not_blank check (btrim(name) <> '')
);
create unique index if not exists uq_universities_name
  on public.universities (lower(btrim(name)));

create table if not exists public.academic_programs (
  id             uuid primary key default gen_random_uuid(),
  discipline_id  uuid not null references public.academic_disciplines (id) on delete restrict,
  university_id  uuid not null references public.universities (id) on delete restrict,
  -- Pointer to the existing content faculty (e.g. the "Constantine" / "Sétif"
  -- rows in qcm_faculties). NULL = no QCM content for this program yet.
  qcm_faculty_id uuid references public.qcm_faculties (id) on delete set null,
  sort_order     int  not null default 0,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (discipline_id, university_id)
);
create index if not exists idx_academic_programs_university
  on public.academic_programs (university_id);
create index if not exists idx_academic_programs_faculty
  on public.academic_programs (qcm_faculty_id);

create table if not exists public.program_years (
  id           uuid primary key default gen_random_uuid(),
  program_id   uuid not null references public.academic_programs (id) on delete restrict,
  label        text not null,
  year_number  smallint,
  -- Pointer to the existing content year (qcm_years). NULL = no content yet.
  qcm_year_id  uuid references public.qcm_years (id) on delete set null,
  sort_order   int  not null default 0,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint program_years_label_not_blank check (btrim(label) <> ''),
  constraint program_years_number_range check (year_number is null or year_number between 1 and 12),
  unique (program_id, label)
);
create index if not exists idx_program_years_program
  on public.program_years (program_id);
create index if not exists idx_program_years_qcm_year
  on public.program_years (qcm_year_id);

-- ---------------------------------------------------------------------------
-- 2. Integrity: a program year may only point at a content year that belongs
--    to the content faculty its program points at.
-- ---------------------------------------------------------------------------
create or replace function public.validate_program_year_link()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_faculty uuid;
  v_year_faculty uuid;
begin
  if new.qcm_year_id is null then
    return new;
  end if;

  select qcm_faculty_id into v_faculty
    from public.academic_programs where id = new.program_id;
  select faculty_id into v_year_faculty
    from public.qcm_years where id = new.qcm_year_id;

  if v_faculty is null then
    raise exception 'Link the program to a content faculty before linking a content year.'
      using errcode = 'check_violation';
  end if;
  if v_year_faculty is distinct from v_faculty then
    raise exception 'That content year belongs to a different faculty than this program.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_program_years_validate on public.program_years;
create trigger trg_program_years_validate
  before insert or update of program_id, qcm_year_id on public.program_years
  for each row execute function public.validate_program_year_link();

-- ---------------------------------------------------------------------------
-- 3. updated_at triggers (same guard pattern as 0007/0009)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_proc where proname = 'set_updated_at') then
    drop trigger if exists trg_academic_disciplines_updated on public.academic_disciplines;
    create trigger trg_academic_disciplines_updated before update on public.academic_disciplines
      for each row execute function public.set_updated_at();

    drop trigger if exists trg_universities_updated on public.universities;
    create trigger trg_universities_updated before update on public.universities
      for each row execute function public.set_updated_at();

    drop trigger if exists trg_academic_programs_updated on public.academic_programs;
    create trigger trg_academic_programs_updated before update on public.academic_programs
      for each row execute function public.set_updated_at();

    drop trigger if exists trg_program_years_updated on public.program_years;
    create trigger trg_program_years_updated before update on public.program_years
      for each row execute function public.set_updated_at();
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 4. RLS
--    * Any signed-in user may READ the catalog (names are not sensitive). The
--      app filters to active rows for pickers; the profile trigger (0030)
--      rejects inactive picks at the database level.
--    * Only admin / super_admin may WRITE (is_super_admin() covers both).
--    * anon has no policy => no access.
-- ---------------------------------------------------------------------------
alter table public.academic_disciplines enable row level security;
alter table public.universities         enable row level security;
alter table public.academic_programs    enable row level security;
alter table public.program_years        enable row level security;

drop policy if exists "academic_disciplines_read" on public.academic_disciplines;
create policy "academic_disciplines_read"
  on public.academic_disciplines for select to authenticated using (true);
drop policy if exists "academic_disciplines_admin_write" on public.academic_disciplines;
create policy "academic_disciplines_admin_write"
  on public.academic_disciplines for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists "universities_read" on public.universities;
create policy "universities_read"
  on public.universities for select to authenticated using (true);
drop policy if exists "universities_admin_write" on public.universities;
create policy "universities_admin_write"
  on public.universities for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists "academic_programs_read" on public.academic_programs;
create policy "academic_programs_read"
  on public.academic_programs for select to authenticated using (true);
drop policy if exists "academic_programs_admin_write" on public.academic_programs;
create policy "academic_programs_admin_write"
  on public.academic_programs for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists "program_years_read" on public.program_years;
create policy "program_years_read"
  on public.program_years for select to authenticated using (true);
drop policy if exists "program_years_admin_write" on public.program_years;
create policy "program_years_admin_write"
  on public.program_years for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

-- Belt and braces: the anon role gets nothing on the new tables.
revoke all on public.academic_disciplines from anon;
revoke all on public.universities         from anon;
revoke all on public.academic_programs    from anon;
revoke all on public.program_years        from anon;

-- ---------------------------------------------------------------------------
-- 5. Starter disciplines (names are admin-editable in the new admin screen).
--    Universities / programs / years are seeded by 0031 from existing data.
-- ---------------------------------------------------------------------------
insert into public.academic_disciplines (name, slug, sort_order)
select v.name, v.slug, v.sort_order
from (values
  ('Medicine',  'medicine',  1),
  ('Dentistry', 'dentistry', 2),
  ('Pharmacy',  'pharmacy',  3)
) as v(name, slug, sort_order)
where not exists (
  select 1 from public.academic_disciplines d where d.slug = v.slug
);

-- Ask the Supabase API layer to pick up the new tables right away.
notify pgrst, 'reload schema';

commit;
