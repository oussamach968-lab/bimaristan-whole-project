-- 0062_leaderboard_half_points.sql
-- Leaderboard: a PARTLY right answer now earns half a point.
--   * fully correct (every right option, no wrong one)  -> 1 point
--   * partly correct (some right options, no wrong one) -> 0.5 point
--   * any wrong option, or nothing ticked              -> 0
-- Each different question still counts once per period, at the best score
-- the student reached on it. Points can now be 12.5, so the columns become numeric.
-- Results already saved for finished months/years keep their old points.

alter table public.leaderboard_result_rows alter column points type numeric(8,1);

drop function if exists public.leaderboard_ranked(timestamptz, timestamptz, uuid[]);

create or replace function public.leaderboard_ranked(
  p_start timestamptz,
  p_end   timestamptz,
  p_py_ids uuid[]
)
returns table (rank integer, user_id uuid, points numeric, answered integer)
language sql
stable
security definer
set search_path = public
as $$
  with members as (
    select sp.user_id, py.qcm_year_id
    from public.student_profiles sp
    join public.program_years py on py.id = sp.program_year_id
    join public.users u          on u.id = sp.user_id
    where sp.program_year_id = any (p_py_ids)
      and sp.academic_completed_at is not null
      and py.qcm_year_id is not null
      and u.role = 'student'
      and u.status = 'active'
  ),
  resp as (
    select m.user_id, ans.question_id, ans.attempt_id, a.submitted_at
    from members m
    join public.qcm_attempts a
         on a.user_id = m.user_id
        and a.status = 'submitted'
        and a.submitted_at >= p_start
        and a.submitted_at <  p_end
    join public.qcm_attempt_answers ans on ans.attempt_id = a.id
    join public.qcm_questions q  on q.id  = ans.question_id
    join public.qcm_lessons   l  on l.id  = q.lesson_id
    join public.qcm_modules   mo on mo.id = l.module_id
    join public.qcm_units     un on un.id = mo.unit_id and un.year_id = m.qcm_year_id
    where exists (
      select 1 from public.qcm_attempt_selected_options s
      where s.attempt_id = ans.attempt_id and s.question_id = ans.question_id
    )
  ),
  counted as (
    select r.user_id, r.question_id, r.submitted_at,
      (select count(*) from public.qcm_options o
        where o.question_id = r.question_id and o.is_correct)                       as n_right,
      (select count(*) from public.qcm_attempt_selected_options s
         join public.qcm_options o on o.id = s.option_id and o.question_id = r.question_id
        where s.attempt_id = r.attempt_id and s.question_id = r.question_id
          and o.is_correct)                                                          as picked_right,
      (select count(*) from public.qcm_attempt_selected_options s
        where s.attempt_id = r.attempt_id and s.question_id = r.question_id
          and not exists (select 1 from public.qcm_options o
                          where o.id = s.option_id and o.question_id = r.question_id
                            and o.is_correct))                                       as picked_wrong
    from resp r
  ),
  graded as (
    select c.user_id, c.question_id, c.submitted_at,
      case
        when c.n_right > 0 and c.picked_wrong = 0 and c.picked_right = c.n_right then 1.0
        when c.n_right > 0 and c.picked_wrong = 0 and c.picked_right > 0          then 0.5
        else 0.0
      end::numeric as score
    from counted c
  ),
  per_question as (
    select g.user_id, g.question_id, max(g.score) as best
    from graded g
    group by g.user_id, g.question_id
  ),
  reached as (
    -- when the student first reached his best score on each question (for ties)
    select pq.user_id, pq.question_id, pq.best,
           (select min(g.submitted_at) from graded g
             where g.user_id = pq.user_id and g.question_id = pq.question_id
               and g.score = pq.best and pq.best > 0) as first_ok
    from per_question pq
  ),
  agg as (
    select r.user_id,
           sum(r.best)::numeric     as points,
           count(*)::integer        as answered,
           max(r.first_ok)          as last_point_at
    from reached r
    group by r.user_id
  )
  select (row_number() over (
            order by agg.points desc, agg.answered asc, agg.last_point_at asc, agg.user_id asc
          ))::integer,
         agg.user_id, agg.points, agg.answered
  from agg
  where agg.points > 0;
$$;

-- 5. Student view: ranking of MY group (the caller never passes a user id)
-- ---------------------------------------------------------------------------
create or replace function public.leaderboard_live(
  p_period text default 'month',
  p_scope  text default 'university',
  p_limit  integer default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_set    public.leaderboard_settings%rowtype;
  v_me     record;
  v_grp    record;
  v_win    record;
  v_limit  integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_total  integer;
  v_myrow  record;
  v_rows   jsonb;
  v_all    jsonb;
begin
  if p_period not in ('month', 'year') or p_scope not in ('university', 'discipline') then
    raise exception 'Invalid ranking filter.' using errcode = 'invalid_parameter_value';
  end if;

  select * into v_set from public.leaderboard_settings limit 1;
  if not found or not v_set.enabled then
    return jsonb_build_object('status', 'disabled');
  end if;

  select sp.program_year_id, sp.academic_completed_at
    into v_me
    from public.student_profiles sp
   where sp.user_id = auth.uid();
  if not found or v_me.program_year_id is null or v_me.academic_completed_at is null then
    return jsonb_build_object('status', 'not_onboarded');
  end if;

  if p_scope = 'discipline' and not v_set.cross_university_enabled then
    return jsonb_build_object('status', 'scope_unavailable');
  end if;

  select * into v_grp from public.leaderboard_group('university', v_me.program_year_id);
  if not found then
    return jsonb_build_object('status', 'not_onboarded');
  end if;
  if v_grp.is_disabled then
    return jsonb_build_object('status', 'group_disabled', 'group_label', v_grp.label);
  end if;
  if not v_grp.content_linked then
    return jsonb_build_object('status', 'no_content', 'group_label', v_grp.label);
  end if;

  if p_scope = 'discipline' then
    select * into v_grp from public.leaderboard_group('discipline', v_me.program_year_id);
    if not found then
      return jsonb_build_object('status', 'scope_unavailable');
    end if;
  end if;

  select * into v_win from public.leaderboard_window(p_period, null);
  if not found then
    return jsonb_build_object('status', 'no_season', 'group_label', v_grp.label);
  end if;

  -- Rank once, then reuse the result (a STABLE function cannot use temp tables).
  select coalesce(jsonb_agg(to_jsonb(rk)), '[]'::jsonb) into v_all
    from public.leaderboard_ranked(v_win.start_ts, v_win.end_ts, v_grp.ids) rk;

  select count(*)::integer into v_total
    from jsonb_to_recordset(v_all) as x(rank integer, user_id uuid, points numeric, answered integer);

  select x.rank, x.points into v_myrow
    from jsonb_to_recordset(v_all) as x(rank integer, user_id uuid, points numeric, answered integer)
   where x.user_id = auth.uid();

  select coalesce(jsonb_agg(t.row_json order by t.rnk), '[]'::jsonb) into v_rows
  from (
    select x.rank as rnk,
           jsonb_build_object(
             'rank',   x.rank,
             'name',   public.leaderboard_display_name(u.full_name),
             'avatar', u.avatar_url,
             'points', x.points,
             'is_me',  (x.user_id = auth.uid()),
             'gold',   coalesce(b.gold, 0),
             'silver', coalesce(b.silver, 0),
             'bronze', coalesce(b.bronze, 0)
           ) as row_json
    from jsonb_to_recordset(v_all) as x(rank integer, user_id uuid, points numeric, answered integer)
    join public.users u on u.id = x.user_id
    left join (
      select rr.user_id,
             count(*) filter (where rr.rank = 1) as gold,
             count(*) filter (where rr.rank = 2) as silver,
             count(*) filter (where rr.rank = 3) as bronze
      from public.leaderboard_result_rows rr
      group by rr.user_id
    ) b on b.user_id = x.user_id
    where x.rank <= v_limit or x.user_id = auth.uid()
  ) t;

  return jsonb_build_object(
    'status',       'ok',
    'period',       p_period,
    'scope',        p_scope,
    'group_label',  v_grp.label,
    'period_label', v_win.label,
    'period_start', v_win.start_ts,
    'period_end',   v_win.end_ts,
    'total',        v_total,
    'me', jsonb_build_object('rank', v_myrow.rank, 'points', coalesce(v_myrow.points, 0)),
    'cross_enabled', v_set.cross_university_enabled,
    'rows',         v_rows
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Admin view: any group, any month (for previews before finalizing)
-- ---------------------------------------------------------------------------
create or replace function public.leaderboard_admin_live(
  p_period          text,
  p_ref             date,
  p_scope           text,
  p_program_year_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_grp  record;
  v_win  record;
  v_rows jsonb;
  v_fin  boolean;
begin
  if not public.is_super_admin() then
    raise exception 'Admins only.' using errcode = 'insufficient_privilege';
  end if;
  if p_period not in ('month', 'year') or p_scope not in ('university', 'discipline') then
    raise exception 'Invalid ranking filter.' using errcode = 'invalid_parameter_value';
  end if;

  select * into v_grp from public.leaderboard_group(p_scope, p_program_year_id);
  if not found then
    return jsonb_build_object('status', 'unknown_group');
  end if;
  select * into v_win from public.leaderboard_window(p_period, p_ref);
  if not found then
    return jsonb_build_object('status', 'no_season', 'group_label', v_grp.label);
  end if;

  select exists (
    select 1 from public.leaderboard_results r
    where r.period_kind = p_period and r.period_start = v_win.start_ts
      and r.scope = p_scope
      and r.group_key = case when p_scope = 'university'
                             then p_program_year_id::text
                             else 'disc:' || v_grp.discipline_id || ':' || v_grp.year_number end
  ) into v_fin;

  select coalesce(jsonb_agg(jsonb_build_object(
           'rank',   r.rank,
           'name',   coalesce(nullif(btrim(u.full_name), ''), 'Student'),
           'email',  u.email,
           'avatar', u.avatar_url,
           'points', r.points,
           'answered', r.answered
         ) order by r.rank), '[]'::jsonb)
    into v_rows
    from public.leaderboard_ranked(v_win.start_ts, v_win.end_ts, v_grp.ids) r
    join public.users u on u.id = r.user_id
   where r.rank <= 200;

  return jsonb_build_object(
    'status',       'ok',
    'group_label',  v_grp.label,
    'period_label', v_win.label,
    'period_start', v_win.start_ts,
    'period_end',   v_win.end_ts,
    'ended',        (v_win.end_ts <= now()),
    'finalized',    v_fin,
    'disabled',     v_grp.is_disabled,
    'content_linked', v_grp.content_linked,
    'rows',         v_rows
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Finalize a FINISHED period for every group (manual, admin only).
--    * Refuses periods that have not ended yet.
--    * Never overwrites: a group already finalized for that period is skipped.
--    * Groups with nobody scoring are skipped (no empty results).
--    * Stores the top 10 with names copied in; badges come from the top 3.
--    Group membership is each student's CURRENT profile, so only finalize
--    soon after a period ends (the admin page says so).
-- ---------------------------------------------------------------------------
create or replace function public.leaderboard_finalize_period(p_kind text, p_ref date)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_win      record;
  v_set      public.leaderboard_settings%rowtype;
  g          record;
  v_grp      record;
  v_result   uuid;
  v_count    integer;
  v_created  integer := 0;
  v_existing integer := 0;
  v_empty    integer := 0;
  v_key      text;
begin
  if not public.is_super_admin() then
    raise exception 'Admins only.' using errcode = 'insufficient_privilege';
  end if;
  if p_kind not in ('month', 'year') then
    raise exception 'Invalid period.' using errcode = 'invalid_parameter_value';
  end if;

  select * into v_win from public.leaderboard_window(p_kind, p_ref);
  if not found then
    raise exception 'No academic year is configured for that date.' using errcode = 'check_violation';
  end if;
  if v_win.end_ts > now() then
    raise exception 'That period has not finished yet.' using errcode = 'check_violation';
  end if;

  select * into v_set from public.leaderboard_settings limit 1;

  -- Every (scope, group) to finalize.
  for g in
    select 'university'::text as scope, py.id as py_id
      from public.program_years py
      join public.academic_programs ap on ap.id = py.program_id
     where py.is_active and ap.is_active
       and not exists (select 1 from public.leaderboard_disabled_groups d where d.program_year_id = py.id)
    union all
    select 'discipline'::text, (array_agg(py.id order by py.id))[1]
      from public.program_years py
      join public.academic_programs ap on ap.id = py.program_id
     where v_set.cross_university_enabled
       and py.is_active and ap.is_active and py.year_number is not null
       and not exists (select 1 from public.leaderboard_disabled_groups d where d.program_year_id = py.id)
     group by ap.discipline_id, py.year_number
  loop
    select * into v_grp from public.leaderboard_group(g.scope, g.py_id);
    if not found then
      continue;
    end if;

    v_key := case when g.scope = 'university'
                  then g.py_id::text
                  else 'disc:' || v_grp.discipline_id || ':' || v_grp.year_number end;

    if exists (select 1 from public.leaderboard_results r
               where r.period_kind = p_kind and r.period_start = v_win.start_ts
                 and r.scope = g.scope and r.group_key = v_key) then
      v_existing := v_existing + 1;
      continue;
    end if;

    select count(*) into v_count
      from public.leaderboard_ranked(v_win.start_ts, v_win.end_ts, v_grp.ids);
    if v_count = 0 then
      v_empty := v_empty + 1;
      continue;
    end if;

    insert into public.leaderboard_results
      (period_kind, period_label, period_start, period_end, scope, group_key, group_label,
       program_year_id, discipline_id, year_number, participants, finalized_by)
    values
      (p_kind, v_win.label, v_win.start_ts, v_win.end_ts, g.scope, v_key, v_grp.label,
       case when g.scope = 'university' then g.py_id end,
       case when g.scope = 'discipline' then v_grp.discipline_id end,
       case when g.scope = 'discipline' then v_grp.year_number end,
       v_count, auth.uid())
    returning id into v_result;

    insert into public.leaderboard_result_rows (result_id, rank, user_id, display_name, points, answered)
    select v_result, r.rank, r.user_id, public.leaderboard_display_name(u.full_name), r.points, r.answered
      from public.leaderboard_ranked(v_win.start_ts, v_win.end_ts, v_grp.ids) r
      join public.users u on u.id = r.user_id
     where r.rank <= 10;

    v_created := v_created + 1;
  end loop;

  return jsonb_build_object(
    'period_label', v_win.label,
    'created',      v_created,
    'already_done', v_existing,
    'no_scores',    v_empty
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. Privileges. Internal helpers: nobody but the owner. Public functions:
--    signed-in users only (admin ones re-check is_super_admin() inside).
-- ---------------------------------------------------------------------------

revoke all on function public.leaderboard_ranked(timestamptz, timestamptz, uuid[]) from public, anon, authenticated;
