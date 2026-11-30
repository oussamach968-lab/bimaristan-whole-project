-- ============================================================================
-- 0046_flashcards_formatted_text.sql
-- Flashcards can now hold formatted text (bold, colours, lists...). The card
-- text is stored as small HTML, which is longer than the words alone, so the
-- stored-length limit goes from 2000 to 10000. The app still limits the
-- VISIBLE text to 2000 characters per side.
-- Safe to run more than once.
-- Rollback (only if no card is longer than 2000 characters):
--   alter table public.flashcards drop constraint flashcards_front_len;
--   alter table public.flashcards add constraint flashcards_front_len
--     check (char_length(btrim(front)) between 1 and 2000);
--   (same for flashcards_back_len / back)
-- ============================================================================

alter table public.flashcards drop constraint if exists flashcards_front_len;
alter table public.flashcards add constraint flashcards_front_len
  check (char_length(btrim(front)) between 1 and 10000);

alter table public.flashcards drop constraint if exists flashcards_back_len;
alter table public.flashcards add constraint flashcards_back_len
  check (char_length(btrim(back)) between 1 and 10000);
