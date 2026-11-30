-- ============================================================================
-- 0026_leaderboard.sql
-- Points system: 1 point per fully-correct answer across all exam sessions.
-- A view aggregates points live from qcm_attempt_answers.
-- A cached `leaderboard_points` column on users avoids a full scan every page
-- load and is updated by a trigger on each new attempt.
-- ============================================================================

begin;

-- 1. Cached points column on users (updated by trigger below).
alter table public.users
  add column if not exists leaderboard_points integer not null default 0;

-- 2. Live leaderboard view (used by admin; student ranking queries use the column).
create or replace view public.leaderboard_view as
select
  u.id,
  u.full_name,
  u.avatar_url,
  u.leaderboard_points as points,
  rank() over (order by u.leaderboard_points desc) as rank
from public.users u
where u.role = 'student'
  and u.status = 'active'
order by u.leaderboard_points desc;

-- Allow any authenticated user to read the view (for student's own rank lookup).
grant select on public.leaderboard_view to authenticated;

-- 3. Trigger function: after a new attempt is inserted, add the correct-answer
--    count for that attempt to the user's cached points.
create or replace function public.update_leaderboard_points()
returns trigger
language plpgsql
security definer
as $$
declare
  v_correct integer;
begin
  -- Count fully-correct answers for this attempt.
  select count(*) into v_correct
  from public.qcm_attempt_answers
  where attempt_id = NEW.id
    and is_correct = true;

  -- Add to the user's running total.
  update public.users
  set leaderboard_points = leaderboard_points + v_correct
  where id = NEW.user_id;

  return NEW;
end;
$$;

drop trigger if exists trg_leaderboard_points on public.qcm_attempts;
create trigger trg_leaderboard_points
  after insert on public.qcm_attempts
  for each row execute function public.update_leaderboard_points();

commit;
