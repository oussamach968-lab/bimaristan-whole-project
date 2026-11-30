-- ============================================================================
-- 0042_flashcard_subdecks.sql
-- Sub-decks: a student can create sub-decks inside a deck (for example one
-- per lesson). Run AFTER 0039_flashcards.sql.
--
-- ADDITIVE ONLY. It adds one column to flashcard_decks and replaces two
-- small trigger functions. No existing deck or card is changed: every deck
-- that exists today simply stays a normal top-level deck.
--
-- RULES (enforced by the database)
--   * One level only: a deck can have sub-decks, a sub-deck cannot have its own.
--   * A sub-deck belongs to a deck of the SAME student.
--   * Limits: 50 top-level decks per student (sub-decks do not count),
--     30 sub-decks per deck, 500 cards per deck or sub-deck (unchanged).
--   * Deleting a deck deletes its sub-decks and all their cards.
--
-- ROLLBACK (removes sub-decks, keeps the top-level decks and their cards):
--   delete from public.flashcard_decks where parent_id is not null;
--   drop trigger if exists trg_flashcard_decks_parent on public.flashcard_decks;
--   drop function if exists public.flashcards_check_parent();
--   alter table public.flashcard_decks drop column if exists parent_id;
--   (then re-run 0039 to restore the original limits function)
-- ============================================================================

begin;

-- 1. The link from a sub-deck to its deck.
alter table public.flashcard_decks
  add column if not exists parent_id uuid references public.flashcard_decks (id) on delete cascade;

create index if not exists idx_flashcard_decks_parent on public.flashcard_decks (parent_id) where parent_id is not null;

-- 2. Parent checks (one level, same student).
create or replace function public.flashcards_check_parent()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  p record;
begin
  if new.parent_id is null then
    return new;
  end if;

  if new.parent_id = new.id then
    raise exception 'invalid_parent' using errcode = 'P0001';
  end if;

  select id, user_id, parent_id into p from public.flashcard_decks where id = new.parent_id;
  if not found or p.user_id <> new.user_id then
    raise exception 'invalid_parent' using errcode = 'P0001';
  end if;

  -- The chosen parent must itself be a top-level deck.
  if p.parent_id is not null then
    raise exception 'nesting_not_allowed' using errcode = 'P0001';
  end if;

  -- A deck that already has sub-decks cannot become a sub-deck.
  if tg_op = 'UPDATE' and exists (select 1 from public.flashcard_decks where parent_id = new.id) then
    raise exception 'nesting_not_allowed' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_flashcard_decks_parent on public.flashcard_decks;
create trigger trg_flashcard_decks_parent
  before insert or update of parent_id on public.flashcard_decks
  for each row execute function public.flashcards_check_parent();

-- 3. Limits: replaces the function from 0039 (same behaviour, plus sub-decks).
create or replace function public.flashcards_enforce_limits()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  if tg_table_name = 'flashcard_decks' then
    if new.parent_id is null then
      select count(*) into n from public.flashcard_decks where user_id = new.user_id and parent_id is null;
      if n >= 50 then
        raise exception 'deck_limit' using errcode = 'P0001', hint = 'You can have up to 50 decks.';
      end if;
    else
      select count(*) into n from public.flashcard_decks where parent_id = new.parent_id;
      if n >= 30 then
        raise exception 'subdeck_limit' using errcode = 'P0001', hint = 'A deck can have up to 30 sub-decks.';
      end if;
    end if;
  elsif tg_table_name = 'flashcards' then
    select count(*) into n from public.flashcards where deck_id = new.deck_id;
    if n >= 500 then
      raise exception 'card_limit' using errcode = 'P0001', hint = 'A deck can hold up to 500 cards.';
    end if;
  end if;
  return new;
end;
$$;

commit;
