-- 0056: a lesson can hold a video, a text, PDF files and a quiz, all together.
--
-- What this adds:
--   * course_lessons.video_url / course_lessons.body : the lesson's video and text
--     (the old single "content_type + content_url" stays and is kept in sync, so
--     nothing that reads it breaks)
--   * lesson_files          : PDF files of a lesson (uploaded to the private
--                             storage bucket "lesson-files", or an old PDF link)
--   * lesson_quiz_questions : the lesson quiz written by the instructor
--                             (2 to 5 options, one or more correct, explanation)
--   * lesson_quiz_attempts  : each time a student submits the quiz (score + answers)
--   * a private storage bucket "lesson-files" (50 MB per file, PDF only)
--
-- Existing lessons are copied over once: a video lesson keeps its video, a text
-- lesson keeps its text, a PDF lesson keeps its PDF link as a file.
--
-- Safe to run more than once.
--
-- Rollback (only if needed; deletes quizzes, attempts and the file list):
--   drop table if exists public.lesson_quiz_attempts;
--   drop table if exists public.lesson_quiz_questions;
--   drop table if exists public.lesson_files;
--   alter table public.course_lessons drop column if exists video_url, drop column if exists body;

alter table public.course_lessons add column if not exists video_url text;
alter table public.course_lessons add column if not exists body text;

create table if not exists public.lesson_files (
  id            uuid primary key default gen_random_uuid(),
  lesson_id     uuid not null references public.course_lessons (id) on delete cascade,
  name          text not null,
  storage_path  text,
  external_url  text,
  size_bytes    bigint,
  sort_order    int not null default 0,
  created_by    uuid references public.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  constraint lesson_files_source check (storage_path is not null or external_url is not null)
);
create index if not exists idx_lesson_files_lesson on public.lesson_files (lesson_id, sort_order);

create table if not exists public.lesson_quiz_questions (
  id           uuid primary key default gen_random_uuid(),
  lesson_id    uuid not null references public.course_lessons (id) on delete cascade,
  question     text not null,
  options      text[] not null,
  correct      int[] not null,
  explanation  text,
  sort_order   int not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint lesson_quiz_options_count check (array_length(options, 1) between 2 and 5),
  constraint lesson_quiz_has_correct check (array_length(correct, 1) >= 1)
);
create index if not exists idx_lesson_quiz_lesson on public.lesson_quiz_questions (lesson_id, sort_order);

create table if not exists public.lesson_quiz_attempts (
  id          uuid primary key default gen_random_uuid(),
  lesson_id   uuid not null references public.course_lessons (id) on delete cascade,
  student_id  uuid not null references public.users (id) on delete cascade,
  score       int not null,
  total       int not null,
  answers     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists idx_lesson_quiz_attempts on public.lesson_quiz_attempts (student_id, lesson_id, created_at desc);

-- Only the app's server (service role) reads and writes these, after its own checks.
alter table public.lesson_files enable row level security;
alter table public.lesson_quiz_questions enable row level security;
alter table public.lesson_quiz_attempts enable row level security;
revoke all on public.lesson_files from public, anon, authenticated;
revoke all on public.lesson_quiz_questions from public, anon, authenticated;
revoke all on public.lesson_quiz_attempts from public, anon, authenticated;

-- Private bucket for the PDFs (students get short-lived links after an access check).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lesson-files', 'lesson-files', false, 52428800, array['application/pdf'])
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Copy existing lessons once
-- ---------------------------------------------------------------------------
update public.course_lessons
   set video_url = content_url
 where content_type = 'video' and video_url is null and content_url is not null;

update public.course_lessons
   set body = content_url
 where content_type = 'text' and body is null and content_url is not null;

insert into public.lesson_files (lesson_id, name, external_url, sort_order)
select l.id, coalesce(nullif(l.title, ''), 'Lesson PDF') || '.pdf', l.content_url, 0
  from public.course_lessons l
 where l.content_type = 'pdf'
   and l.content_url is not null
   and not exists (select 1 from public.lesson_files f where f.lesson_id = l.id);
