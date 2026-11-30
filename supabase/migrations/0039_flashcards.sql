-- ============================================================================
-- 0039_flashcards.sql
-- Student flashcards: personal decks + cards with spaced repetition.
--
-- ADDITIVE ONLY. Creates 2 new tables and 3 functions. It does not touch any
-- existing table. Safe to re-run.
--
--   flashcard_decks   a student's named deck
--   flashcards        a card (front/back) with a difficulty and a next-review date
--
-- SPACED REPETITION (decided by the product owner)
--   Hard   -> shown again after 1 day
--   Medium -> shown again after 3 days
--   Easy   -> shown again after 10 days
--   A card that was never rated is "new" and is due immediately.
--   The "Revision deck" in the app is not a table: it is every card, from every
--   deck of the student, whose next_review_at is now or earlier.
--
-- WHO CAN TOUCH WHAT
--   * Every row belongs to one student. A student can only see and change
--     their own decks and cards (row-level security). Nobody else, including
--     other students, can read them.
--   * Limits are enforced by the database: 50 decks per student, 500 cards per
--     deck, and text length limits.
--   * The review date is computed by the database clock (not the browser).
--
-- ROLLBACK (removes the feature only):
--   drop function if exists public.flashcard_review(uuid, text);
--   drop function if exists public.flashcard_deck_stats();
--   drop function if exists public.flashcards_enforce_limits();
--   drop table if exists public.flashcards, public.flashcard_decks cascade;
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Decks
-- ---------------------------------------------------------------------------
create table if not exists public.flashcard_decks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users (id) on delete cascade,
  title       text not null,
  description text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint flashcard_decks_title_len check (char_length(btrim(title)) between 1 and 80),
  constraint flashcard_decks_desc_len  check (description is null or char_length(description) <= 300)
);

create index if not exists idx_flashcard_decks_user on public.flashcard_decks (user_id, created_at);

-- ---------------------------------------------------------------------------
-- 2. Cards
-- ---------------------------------------------------------------------------
create table if not exists public.flashcards (
  id                 uuid primary key default gen_random_uuid(),
  deck_id            uuid not null references public.flashcard_decks (id) on delete cascade,
  user_id            uuid not null references public.users (id) on delete cascade,
  front              text not null,
  back               text not null,
  difficulty         text,                                  -- null = new / not rated yet
  next_review_at     timestamptz not null default now(),
  last_reviewed_at   timestamptz,
  review_count       integer not null default 0,
  -- Set when the card was made from a practice question (Mistakes notebook).
  source_question_id uuid references public.qcm_questions (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint flashcards_front_len check (char_length(btrim(front)) between 1 and 2000),
  constraint flashcards_back_len  check (char_length(btrim(back))  between 1 and 2000),
  constraint flashcards_difficulty check (difficulty is null or difficulty in ('easy', 'medium', 'hard'))
);

create index if not exists idx_flashcards_deck on public.flashcards (deck_id, created_at);
create index if not exists idx_flashcards_due  on public.flashcards (user_id, next_review_at);
-- A practice question can be added to a given deck only once.
create unique index if not exists uq_flashcards_deck_source
  on public.flashcards (deck_id, source_question_id) where source_question_id is not null;

-- ---------------------------------------------------------------------------
-- 3. Limits (50 decks per student, 500 cards per deck)
-- ---------------------------------------------------------------------------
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
    select count(*) into n from public.flashcard_decks where user_id = new.user_id;
    if n >= 50 then
      raise exception 'deck_limit' using errcode = 'P0001', hint = 'You can have up to 50 decks.';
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

drop trigger if exists trg_flashcard_decks_limit on public.flashcard_decks;
create trigger trg_flashcard_decks_limit
  before insert on public.flashcard_decks
  for each row execute function public.flashcards_enforce_limits();

drop trigger if exists trg_flashcards_limit on public.flashcards;
create trigger trg_flashcards_limit
  before insert on public.flashcards
  for each row execute function public.flashcards_enforce_limits();

-- Keep updated_at fresh.
create or replace function public.flashcards_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_flashcard_decks_touch on public.flashcard_decks;
create trigger trg_flashcard_decks_touch
  before update on public.flashcard_decks
  for each row execute function public.flashcards_touch_updated_at();

drop trigger if exists trg_flashcards_touch on public.flashcards;
create trigger trg_flashcards_touch
  before update on public.flashcards
  for each row execute function public.flashcards_touch_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Row-level security: a student sees and changes only their own rows
-- ---------------------------------------------------------------------------
alter table public.flashcard_decks enable row level security;
alter table public.flashcards      enable row level security;

drop policy if exists "flashcard_decks_own" on public.flashcard_decks;
create policy "flashcard_decks_own" on public.flashcard_decks
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "flashcards_own" on public.flashcards;
create policy "flashcards_own" on public.flashcards
  for all
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.flashcard_decks d
      where d.id = flashcards.deck_id and d.user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- 5. Rate a card: sets the difficulty and the next review date.
--    hard = 1 day, medium = 3 days, easy = 10 days (database clock).
--    Runs as the caller, so row-level security still applies.
-- ---------------------------------------------------------------------------
create or replace function public.flashcard_review(p_card uuid, p_level text)
returns timestamptz
language plpgsql
security invoker
set search_path = public
as $$
declare
  days integer;
  due  timestamptz;
begin
  if auth.uid() is null then
    raise exception 'not_signed_in' using errcode = '28000';
  end if;

  days := case p_level when 'hard' then 1 when 'medium' then 3 when 'easy' then 10 else null end;
  if days is null then
    raise exception 'invalid_level' using errcode = '22023';
  end if;

  due := now() + make_interval(days => days);

  update public.flashcards
     set difficulty       = p_level,
         next_review_at   = due,
         last_reviewed_at = now(),
         review_count     = review_count + 1
   where id = p_card
     and user_id = auth.uid();

  if not found then
    raise exception 'card_not_found' using errcode = 'P0002';
  end if;

  return due;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Per-deck counts for the "My decks" page (total / due now / new).
-- ---------------------------------------------------------------------------
create or replace function public.flashcard_deck_stats()
returns table (deck_id uuid, total bigint, due bigint, new_cards bigint)
language sql
stable
security invoker
set search_path = public
as $$
  select c.deck_id,
         count(*)                                        as total,
         count(*) filter (where c.next_review_at <= now()) as due,
         count(*) filter (where c.difficulty is null)    as new_cards
    from public.flashcards c
   where c.user_id = auth.uid()
   group by c.deck_id;
$$;

revoke all on function public.flashcard_review(uuid, text) from public, anon;
revoke all on function public.flashcard_deck_stats()       from public, anon;
grant execute on function public.flashcard_review(uuid, text) to authenticated;
grant execute on function public.flashcard_deck_stats()       to authenticated;

commit;
