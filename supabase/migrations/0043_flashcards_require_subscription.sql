-- ============================================================================
-- 0043_flashcards_require_subscription.sql
-- Flashcards are for students with an ACTIVE QCM subscription (any faculty,
-- year or duration). This is the database side of that rule: creating a new
-- deck, sub-deck or card is refused unless the signed-in student has an active,
-- non-expired row in qcm_subscriptions. Run AFTER 0039 (and 0042).
--
-- ADDITIVE ONLY. It only READS qcm_subscriptions and users; it does not change
-- the QCM subscriptions or any existing deck/card. Two small triggers.
--
-- Who is allowed to create flashcards
--   * a student with an active, non-expired QCM subscription
--   * staff: super_admin, admin, mod (same people who skip the QCM gate)
--   * server-side/background jobs that are not a signed-in user
--
-- Existing decks and cards are kept when a subscription ends; the student just
-- cannot use or add to them until they subscribe again (the app shows the
-- "buy a subscription" card).
--
-- ROLLBACK:
--   drop trigger if exists trg_flashcard_decks_subscription on public.flashcard_decks;
--   drop trigger if exists trg_flashcards_subscription on public.flashcards;
--   drop function if exists public.flashcards_require_subscription();
-- ============================================================================

begin;

create or replace function public.flashcards_require_subscription()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  -- Not a signed-in end user (service role / maintenance): allow.
  if uid is null then
    return new;
  end if;

  if exists (select 1 from public.users u where u.id = uid and u.role in ('super_admin', 'admin', 'mod')) then
    return new;
  end if;

  if exists (
    select 1 from public.qcm_subscriptions s
     where s.user_id = uid
       and s.status = 'active'
       and s.expires_at > now()
  ) then
    return new;
  end if;

  raise exception 'subscription_required' using errcode = 'P0001',
    hint = 'An active QCM subscription is needed to use flashcards.';
end;
$$;

drop trigger if exists trg_flashcard_decks_subscription on public.flashcard_decks;
create trigger trg_flashcard_decks_subscription
  before insert on public.flashcard_decks
  for each row execute function public.flashcards_require_subscription();

drop trigger if exists trg_flashcards_subscription on public.flashcards;
create trigger trg_flashcards_subscription
  before insert on public.flashcards
  for each row execute function public.flashcards_require_subscription();

commit;
