-- ============================================================================
-- 0005_qcm_hierarchy.sql
-- Adds the full QCM hierarchy:  Unit -> Specialty(module) -> Lesson -> Question
--
-- You chose to START FRESH (no old questions kept), so this safely clears the
-- existing placeholder QCM content first, then enforces "every question must
-- belong to a lesson".
--
-- Run AFTER 0001..0004. Safe to run once. Idempotent where practical.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 0. Start fresh: remove existing placeholder QCM content.
--    Order respects foreign keys (children first). Attempt history is cleared
--    too, since those questions are going away.
-- ---------------------------------------------------------------------------
delete from public.qcm_attempt_selected_options;
delete from public.qcm_attempt_answers;
delete from public.qcm_attempts;
delete from public.qcm_options;
delete from public.qcm_questions;
delete from public.qcm_modules;

-- ---------------------------------------------------------------------------
-- 1. Units  (top level — e.g. "Unité 3", "Unité 4")
-- ---------------------------------------------------------------------------
create table if not exists public.qcm_units (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  study_year  smallint,
  sort_order  int  not null default 0,
  is_active   boolean not null default true,
  created_by  uuid references public.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. Link each specialty (module) to a unit.
--    Existing modules are gone (cleared above), so we can add the column and
--    then require it for all NEW modules.
-- ---------------------------------------------------------------------------
alter table public.qcm_modules
  add column if not exists unit_id uuid references public.qcm_units (id) on delete cascade;

-- enforce required going forward
alter table public.qcm_modules
  alter column unit_id set not null;

-- ---------------------------------------------------------------------------
-- 3. Lessons  (under a specialty/module — e.g. "Anatomie de l'Œil")
-- ---------------------------------------------------------------------------
create table if not exists public.qcm_lessons (
  id          uuid primary key default gen_random_uuid(),
  module_id   uuid not null references public.qcm_modules (id) on delete cascade,
  title       text not null,
  sort_order  int  not null default 0,
  is_active   boolean not null default true,
  created_by  uuid references public.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 4. Link each question to exactly one lesson (required).
-- ---------------------------------------------------------------------------
alter table public.qcm_questions
  add column if not exists lesson_id uuid references public.qcm_lessons (id) on delete cascade;

alter table public.qcm_questions
  alter column lesson_id set not null;

-- ---------------------------------------------------------------------------
-- 5. Helpful indexes for the wizard's drill-down queries.
-- ---------------------------------------------------------------------------
create index if not exists idx_qcm_modules_unit   on public.qcm_modules (unit_id);
create index if not exists idx_qcm_lessons_module  on public.qcm_lessons (module_id);
create index if not exists idx_qcm_questions_lesson on public.qcm_questions (lesson_id);

-- ---------------------------------------------------------------------------
-- 6. updated_at triggers (reuse the project's set_updated_at() if present).
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_proc where proname = 'set_updated_at') then
    drop trigger if exists trg_qcm_units_updated on public.qcm_units;
    create trigger trg_qcm_units_updated before update on public.qcm_units
      for each row execute function public.set_updated_at();

    drop trigger if exists trg_qcm_lessons_updated on public.qcm_lessons;
    create trigger trg_qcm_lessons_updated before update on public.qcm_lessons
      for each row execute function public.set_updated_at();
  end if;
end $$;

commit;
