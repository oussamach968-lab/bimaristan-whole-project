-- ============================================================================
-- 0031_academic_seed_setif_constantine.sql
-- Feature 1 — seed the catalog from your EXISTING content. Reads qcm_faculties
-- and qcm_years; writes only to the four new catalog tables. It does not
-- modify, move or delete any QCM row.
--
-- Matches faculties by exact name (trimmed): 'Constantine' and 'Sétif'.
-- The empty leftover faculty 'Médecine' is deliberately NOT seeded.
-- Idempotent: running it twice creates nothing new.
--
-- Run AFTER 0029 and 0030. Review the result with the queries at the bottom.
--
-- ROLLBACK (catalog rows only — safe while no student has onboarded):
--   delete from public.program_years;          -- or restrict by program
--   delete from public.academic_programs;
--   delete from public.universities;
-- Once students have onboarded, do not delete: set is_active = false instead.
-- ============================================================================

begin;

-- 1. Universities (name copied from the faculty name; edit later in the admin
--    screen, e.g. to the full official name).
insert into public.universities (name, sort_order)
select btrim(f.name), row_number() over (order by btrim(f.name))
from public.qcm_faculties f
where btrim(f.name) in ('Constantine', 'Sétif')
  and not exists (
    select 1 from public.universities u
    where lower(btrim(u.name)) = lower(btrim(f.name))
  );

-- 2. Programs: Medicine at each of those universities, pointing at the
--    existing content faculty.
insert into public.academic_programs (discipline_id, university_id, qcm_faculty_id)
select d.id, u.id, f.id
from public.qcm_faculties f
join public.universities u
  on lower(btrim(u.name)) = lower(btrim(f.name))
join public.academic_disciplines d
  on d.slug = 'medicine'
where btrim(f.name) in ('Constantine', 'Sétif')
  and not exists (
    select 1 from public.academic_programs p
    where p.discipline_id = d.id and p.university_id = u.id
  );

-- 3. Program years: one per existing content year, linked by id.
--    year_number: the existing number if set, otherwise the digits found in
--    the label ("2ndYEAR" -> 2, "1er année" -> 1). Admins can correct labels
--    and numbers afterwards; QCM content is not affected.
insert into public.program_years (program_id, label, year_number, qcm_year_id, sort_order)
select p.id,
       btrim(y.label),
       coalesce(
         case when y.year_number between 1 and 12 then y.year_number end,
         case when regexp_replace(y.label, '\D', '', 'g') ~ '^[0-9]{1,2}$'
                   and regexp_replace(y.label, '\D', '', 'g')::int between 1 and 12
              then regexp_replace(y.label, '\D', '', 'g')::smallint end
       ),
       y.id,
       coalesce(y.sort_order, 0)
from public.academic_programs p
join public.qcm_years y on y.faculty_id = p.qcm_faculty_id
where p.qcm_faculty_id is not null
  and btrim(y.label) <> ''
  and not exists (
    select 1 from public.program_years py
    where py.program_id = p.id and py.label = btrim(y.label)
  );

commit;

-- ---------------------------------------------------------------------------
-- Review (read-only). Expected for your current data:
--   Constantine -> 2ndYEAR (93 q), 3rdYEAR (0 q)
--   Sétif       -> 1er année (30 q), 2ème année (0 q), 3ème année (786 q)
-- ---------------------------------------------------------------------------
-- select u.name as university, d.name as discipline, py.label, py.year_number,
--        py.qcm_year_id is not null as linked_to_content, py.is_active
-- from public.program_years py
-- join public.academic_programs p on p.id = py.program_id
-- join public.universities u on u.id = p.university_id
-- join public.academic_disciplines d on d.id = p.discipline_id
-- order by u.name, py.sort_order, py.label;
