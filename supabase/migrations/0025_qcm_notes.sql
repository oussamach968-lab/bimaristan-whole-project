-- ============================================================================
-- 0025_qcm_notes.sql
-- Personal notes students add to MCQ questions during a session.
-- Collections let them group selected notes, name them, and print them.
-- ============================================================================

begin;

-- One note per (student, question). Updated in-place if they revise it.
create table if not exists public.qcm_notes (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.users (id) on delete cascade,
  question_id     uuid not null references public.qcm_questions (id) on delete cascade,
  -- Session context (display only — not a FK so notes survive deleted sessions)
  session_module_id    text,
  session_module_title text,
  -- The note itself
  body            text not null,
  updated_at      timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  unique (user_id, question_id)
);

create index if not exists idx_qcm_notes_user     on public.qcm_notes (user_id);
create index if not exists idx_qcm_notes_question on public.qcm_notes (question_id);
create index if not exists idx_qcm_notes_session  on public.qcm_notes (user_id, session_module_id);

alter table public.qcm_notes enable row level security;

drop policy if exists "notes_own" on public.qcm_notes;
create policy "notes_own" on public.qcm_notes
  for all using (user_id = auth.uid());

-- Named collections of notes.
create table if not exists public.note_collections (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.users (id) on delete cascade,
  name       text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_note_collections_user on public.note_collections (user_id);
alter table public.note_collections enable row level security;

drop policy if exists "collections_own" on public.note_collections;
create policy "collections_own" on public.note_collections
  for all using (user_id = auth.uid());

-- Many notes → many collections join.
create table if not exists public.note_collection_items (
  collection_id uuid not null references public.note_collections (id) on delete cascade,
  note_id       uuid not null references public.qcm_notes (id) on delete cascade,
  primary key (collection_id, note_id)
);

alter table public.note_collection_items enable row level security;

drop policy if exists "collection_items_own" on public.note_collection_items;
create policy "collection_items_own" on public.note_collection_items
  for all using (
    exists (
      select 1 from public.note_collections c
      where c.id = collection_id and c.user_id = auth.uid()
    )
  );

commit;
