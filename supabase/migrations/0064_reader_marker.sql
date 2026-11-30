-- 0064_reader_marker.sql
-- Reader: a second, smoother highlighter (free-hand "marker" that follows the finger).
-- Notes can also be attached to highlights / underlines (uses the existing text column).
alter table public.book_annotations drop constraint if exists book_annotations_kind_check;
alter table public.book_annotations add constraint book_annotations_kind_check
  check (kind in ('highlight', 'note', 'underline', 'pen', 'marker'));
alter table public.lesson_file_annotations drop constraint if exists lesson_file_annotations_kind_check;
alter table public.lesson_file_annotations add constraint lesson_file_annotations_kind_check
  check (kind in ('highlight', 'note', 'underline', 'pen', 'marker'));
