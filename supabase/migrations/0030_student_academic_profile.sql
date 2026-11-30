-- ============================================================================
-- 0030_student_academic_profile.sql
-- Feature 1 — academic profile columns + database-level validation.
--
-- ADDITIVE ONLY. Adds 3 nullable columns to public.student_profiles and a
-- validation trigger. The legacy columns (university, study_year, specialty,
-- wilaya) are NOT touched. No existing row is modified: every current profile
-- gets NULL in the new columns, which means "has not completed onboarding".
-- No RLS policy is changed or weakened (the two existing own-row policies stay).
--
-- WHY A TRIGGER: the existing own-row policies let a student write any column
-- of their own profile row directly through the API. This trigger makes sure
-- no one — through the app or around it — can save a program/year that does
-- not exist, is inactive, or does not belong together.
--
-- Run AFTER 0029.
--
-- ROLLBACK (removes only what this file added; no data loss for old columns):
--   drop trigger if exists trg_student_profiles_academic on public.student_profiles;
--   drop function if exists public.validate_student_academic_profile();
--   alter table public.student_profiles
--     drop column if exists academic_completed_at,
--     drop column if exists program_year_id,
--     drop column if exists program_id;
-- ============================================================================

begin;

alter table public.student_profiles
  add column if not exists program_id             uuid
    references public.academic_programs (id) on delete restrict,
  add column if not exists program_year_id        uuid
    references public.program_years (id) on delete restrict,
  add column if not exists academic_completed_at  timestamptz;

create index if not exists idx_student_profiles_program
  on public.student_profiles (program_id);
create index if not exists idx_student_profiles_program_year
  on public.student_profiles (program_year_id);

create or replace function public.validate_student_academic_profile()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_year_program  uuid;
  v_year_active   boolean;
  v_prog_active   boolean;
  v_disc_active   boolean;
  v_uni_active    boolean;
  v_found         boolean;
begin
  -- Nothing academic set => leave the row alone (legacy / not onboarded).
  if new.program_id is null
     and new.program_year_id is null
     and new.academic_completed_at is null then
    return new;
  end if;

  if new.program_year_id is not null and new.program_id is null then
    raise exception 'Choose a program before choosing a year.'
      using errcode = 'check_violation';
  end if;

  if new.academic_completed_at is not null
     and (new.program_id is null or new.program_year_id is null) then
    raise exception 'A completed academic profile needs a program and a year.'
      using errcode = 'check_violation';
  end if;

  -- The year must belong to the chosen program (checked on every write).
  if new.program_year_id is not null then
    select program_id, is_active
      into v_year_program, v_year_active
      from public.program_years
     where id = new.program_year_id;
    if not found then
      raise exception 'Unknown academic year.' using errcode = 'check_violation';
    end if;
    if v_year_program is distinct from new.program_id then
      raise exception 'That year does not belong to the selected program.'
        using errcode = 'check_violation';
    end if;
  end if;

  -- Active checks only when the selection is new or changed, so deactivating
  -- a catalog entry later never blocks unrelated profile updates.
  if tg_op = 'INSERT'
     or new.program_id is distinct from old.program_id
     or new.program_year_id is distinct from old.program_year_id then

    if new.program_id is not null then
      select p.is_active, d.is_active, u.is_active, true
        into v_prog_active, v_disc_active, v_uni_active, v_found
        from public.academic_programs p
        join public.academic_disciplines d on d.id = p.discipline_id
        join public.universities u         on u.id = p.university_id
       where p.id = new.program_id;
      if v_found is not true then
        raise exception 'Unknown academic program.' using errcode = 'check_violation';
      end if;
      if not (v_prog_active and v_disc_active and v_uni_active) then
        raise exception 'That discipline or university is not available.'
          using errcode = 'check_violation';
      end if;
    end if;

    if new.program_year_id is not null and v_year_active is not true then
      raise exception 'That academic year is not available.'
        using errcode = 'check_violation';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_student_profiles_academic on public.student_profiles;
create trigger trg_student_profiles_academic
  before insert or update on public.student_profiles
  for each row execute function public.validate_student_academic_profile();

-- Ask the Supabase API layer to pick up the new columns right away.
notify pgrst, 'reload schema';

commit;
