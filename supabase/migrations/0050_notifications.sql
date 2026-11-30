-- ============================================================================
-- 0050_notifications.sql
-- In-app notifications (the bell in the top bar and the Notifications page).
--
-- Students are told about
--   * a subscription (or course access) that ends in about a week and in 3 days
--   * a new lesson uploaded in a course they bought
--   * flashcards that are due for revision today
--   * the admin's reply when a question they reported is fixed / reviewed
--     (with the name of the admin who replied)
-- Admins (admin + super_admin) are told about
--   * a student who bought a subscription or a course
--   * a question that a student reported
--   * questions that other admins / moderators added
--
-- HOW IT WORKS (and why nothing existing is touched)
--   The notifications are WORKED OUT from data that already exists, each time a
--   person's app asks for them (at most once every 3 minutes per person). Nothing
--   is attached to the subscription, enrollment or question tables, so the MCQ
--   subscriptions are only READ, never changed.
--
-- The only change to an existing table: course_lessons gets a created_at column
-- (empty for lessons that already exist, "now" for lessons added from now on) so
-- the app can tell when a lesson is new.
--
-- Needs 0044 first (admin_role()) and 0047 (question flags).
-- Safe to run more than once.
--
-- Rollback:
--   drop function if exists public.sync_my_notifications(boolean);
--   drop function if exists public.my_notifications(int, int, boolean);
--   drop function if exists public.notifications_mark_read(uuid[]);
--   drop table if exists public.user_notifications;
--   drop table if exists public.notification_state;
--   -- (optional) alter table public.course_lessons drop column if exists created_at;
-- ============================================================================

alter table public.course_lessons add column if not exists created_at timestamptz;
alter table public.course_lessons alter column created_at set default now();

create table if not exists public.user_notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users (id) on delete cascade,
  kind        text not null,
  title       text not null,
  body        text,
  href        text,
  data        jsonb not null default '{}'::jsonb,
  dedupe_key  text not null,
  created_at  timestamptz not null default now(),
  read_at     timestamptz,
  unique (user_id, dedupe_key)
);
create index if not exists idx_user_notifications_user on public.user_notifications (user_id, created_at desc);
create index if not exists idx_user_notifications_unread on public.user_notifications (user_id) where read_at is null;

create table if not exists public.notification_state (
  user_id        uuid primary key references public.users (id) on delete cascade,
  last_synced_at timestamptz not null default now()
);

alter table public.user_notifications enable row level security;
alter table public.notification_state enable row level security;
revoke all on public.user_notifications from anon, authenticated;
revoke all on public.notification_state from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Work out my notifications. Returns how many are unread.
-- Cheap when called again within 3 minutes (unless p_force).
-- ---------------------------------------------------------------------------
create or replace function public.sync_my_notifications(p_force boolean default false)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  uid       uuid := auth.uid();
  v_role    text;
  v_last    timestamptz;
  v_due     int;
  v_access  boolean;
  v_today   text := to_char(now() at time zone 'Africa/Algiers', 'YYYY-MM-DD');
begin
  if uid is null then
    return 0;
  end if;

  select u.role::text into v_role from public.users u where u.id = uid;
  if v_role is null then
    return 0;
  end if;

  select s.last_synced_at into v_last from public.notification_state s where s.user_id = uid;
  if v_last is not null and not coalesce(p_force, false) and v_last > now() - interval '3 minutes' then
    return (select count(*)::int from public.user_notifications n where n.user_id = uid and n.read_at is null);
  end if;

  insert into public.notification_state (user_id, last_synced_at) values (uid, now())
  on conflict (user_id) do update set last_synced_at = excluded.last_synced_at;

  -- Keep the list tidy: forget anything older than 90 days.
  delete from public.user_notifications where user_id = uid and created_at < now() - interval '90 days';

  ---------------------------------------------------------------------------
  -- 1. QCM subscription ending: about a week before, and 3 days before.
  --    (Skipped when the student already renewed.)
  ---------------------------------------------------------------------------
  insert into public.user_notifications (user_id, kind, title, body, href, data, dedupe_key, created_at)
  select uid, 'subscription_ending',
         case when s.expires_at <= now() + interval '3 days'
              then 'Your subscription ends in 3 days'
              else 'Your subscription ends in about a week' end,
         'Your QCM subscription ends on ' || to_char(s.expires_at at time zone 'Africa/Algiers', 'FMDD Mon YYYY')
           || '. Renew before then so you do not lose access to the QCM bank and flashcards.',
         '/dashboard/subscribe',
         jsonb_build_object('expires_at', s.expires_at),
         case when s.expires_at <= now() + interval '3 days' then 'sub3:' else 'sub7:' end || s.id::text,
         now()
    from public.qcm_subscriptions s
   where s.user_id = uid
     and s.status = 'active'
     and s.expires_at > now()
     and s.expires_at <= now() + interval '7 days'
     and not exists (
       select 1 from public.qcm_subscriptions s2
        where s2.user_id = uid and s2.status = 'active'
          and s2.id <> s.id and s2.expires_at > s.expires_at
     )
  on conflict (user_id, dedupe_key) do nothing;

  ---------------------------------------------------------------------------
  -- 2. Course access ending (courses that expire): a week and 3 days before.
  ---------------------------------------------------------------------------
  insert into public.user_notifications (user_id, kind, title, body, href, data, dedupe_key, created_at)
  select uid, 'course_ending',
         case when e.expires_at <= now() + interval '3 days'
              then 'Your access to "' || c.title || '" ends in 3 days'
              else 'Your access to "' || c.title || '" ends in about a week' end,
         'Access ends on ' || to_char(e.expires_at at time zone 'Africa/Algiers', 'FMDD Mon YYYY') || '.',
         '/dashboard/courses/' || c.slug || '/learn',
         jsonb_build_object('expires_at', e.expires_at, 'course_id', c.id),
         case when e.expires_at <= now() + interval '3 days' then 'enr3:' else 'enr7:' end || e.id::text,
         now()
    from public.enrollments e
    join public.courses c on c.id = e.course_id
   where e.student_id = uid
     and e.status = 'active'
     and e.expires_at is not null
     and e.expires_at > now()
     and e.expires_at <= now() + interval '7 days'
  on conflict (user_id, dedupe_key) do nothing;

  ---------------------------------------------------------------------------
  -- 3. New lessons in a course I bought (one notification per course per day).
  ---------------------------------------------------------------------------
  insert into public.user_notifications (user_id, kind, title, body, href, data, dedupe_key, created_at)
  select uid, 'new_lessons',
         case when g.n = 1 then 'New lesson in "' || g.title || '"'
              else g.n || ' new lessons in "' || g.title || '"' end,
         case when g.n = 1 then g.first_title
              else g.first_title || ' and ' || (g.n - 1) || ' more' end,
         '/dashboard/courses/' || g.slug || '/learn',
         jsonb_build_object('n', g.n, 'course_id', g.course_id),
         'lessons:' || g.course_id::text || ':' || g.d::text,
         g.latest
    from (
      select c.id as course_id, c.title, c.slug,
             (l.created_at at time zone 'Africa/Algiers')::date as d,
             count(distinct l.id)::int as n,
             (array_agg(l.title order by l.sort_order, l.created_at))[1] as first_title,
             max(l.created_at) as latest
        from public.enrollments e
        join public.courses c on c.id = e.course_id
        join public.course_sections cs on cs.course_id = c.id
        join public.course_lessons l on l.section_id = cs.id
       where e.student_id = uid
         and e.status = 'active'
         and (e.expires_at is null or e.expires_at > now())
         and l.created_at is not null
         and l.created_at > greatest(e.created_at, now() - interval '14 days')
       group by c.id, c.title, c.slug, (l.created_at at time zone 'Africa/Algiers')::date
    ) g
  on conflict (user_id, dedupe_key) do update
    set title = excluded.title,
        body = excluded.body,
        data = excluded.data,
        created_at = excluded.created_at,
        read_at = case when (public.user_notifications.data ->> 'n') is distinct from (excluded.data ->> 'n')
                       then null else public.user_notifications.read_at end;

  ---------------------------------------------------------------------------
  -- 4. Flashcards due today (only for people who can use flashcards).
  ---------------------------------------------------------------------------
  v_access := v_role in ('super_admin', 'admin', 'mod')
              or exists (select 1 from public.qcm_subscriptions s
                          where s.user_id = uid and s.status = 'active' and s.expires_at > now());
  if v_access then
    select count(*)::int into v_due from public.flashcards f
     where f.user_id = uid and f.next_review_at <= now();
    if v_due > 0 then
      insert into public.user_notifications (user_id, kind, title, body, href, data, dedupe_key, created_at)
      values (uid, 'flashcards_due', 'Flashcards to review today',
              case when v_due = 1 then '1 card is ready for revision.'
                   else v_due || ' cards are ready for revision.' end,
              '/dashboard/flashcards/revision',
              jsonb_build_object('n', v_due),
              'cards:' || v_today, now())
      on conflict (user_id, dedupe_key) do update
        set body = excluded.body, data = excluded.data;
    end if;
  end if;

  ---------------------------------------------------------------------------
  -- 5. The admin's reply to a question I reported.
  ---------------------------------------------------------------------------
  insert into public.user_notifications (user_id, kind, title, body, href, data, dedupe_key, created_at)
  select uid, 'flag_reply',
         case f.status when 'resolved' then 'Your report was fixed'
                       else 'Your report was reviewed' end,
         coalesce(nullif(btrim(f.resolution_note), ''),
                  case f.status when 'resolved' then 'Thank you. The question has been corrected.'
                                else 'We looked at it and found no problem with the question.' end),
         null,
         jsonb_build_object(
           'status', f.status,
           'question', left(btrim(regexp_replace(coalesce(q.question_text, ''), '<[^>]*>', ' ', 'g')), 140),
           'reason', f.reason,
           'your_message', f.message,
           'reply', nullif(btrim(f.resolution_note), ''),
           'by', coalesce(nullif(a.full_name::text, ''), 'Bimaristan team'),
           'by_role', case a.role::text when 'super_admin' then 'Admin' when 'admin' then 'Admin'
                                        when 'mod' then 'Moderator' else 'Team' end),
         'flagres:' || f.id::text,
         f.resolved_at
    from public.qcm_question_flags f
    left join public.qcm_questions q on q.id = f.question_id
    left join public.users a on a.id = f.resolved_by
   where f.user_id = uid
     and f.status in ('resolved', 'dismissed')
     and f.resolved_at is not null
     and f.resolved_at > now() - interval '60 days'
  on conflict (user_id, dedupe_key) do nothing;

  ---------------------------------------------------------------------------
  -- Admin-only: what happened on the platform.
  ---------------------------------------------------------------------------
  if v_role in ('admin', 'super_admin') then

    -- a student bought (or was given) a QCM subscription
    insert into public.user_notifications (user_id, kind, title, body, href, data, dedupe_key, created_at)
    select uid, 'admin_subscription',
           case when coalesce(s.amount, 0) = 0
                then 'Subscription granted to ' || coalesce(nullif(u.full_name::text, ''), u.email::text, 'a student')
                else coalesce(nullif(u.full_name::text, ''), u.email::text, 'A student') || ' bought a subscription' end,
           coalesce(y.label::text, 'QCM') || case when coalesce(s.amount, 0) > 0
                then ' - ' || trim(to_char(s.amount, 'FM999G999G990')) || ' DZD' else '' end,
           '/dashboard/admin/students/' || s.user_id::text,
           jsonb_build_object('subscription_id', s.id, 'student_id', s.user_id),
           'asub:' || s.id::text,
           coalesce(s.starts_at, s.created_at)
      from public.qcm_subscriptions s
      join public.users u on u.id = s.user_id
      left join public.qcm_years y on y.id = s.year_id
     where s.status = 'active'
       and s.user_id <> uid
       and coalesce(s.starts_at, s.created_at) > now() - interval '7 days'
    on conflict (user_id, dedupe_key) do nothing;

    -- a student bought a course
    insert into public.user_notifications (user_id, kind, title, body, href, data, dedupe_key, created_at)
    select uid, 'admin_course_purchase',
           coalesce(nullif(u.full_name::text, ''), u.email::text, 'A student') || ' bought a course',
           c.title,
           '/dashboard/admin/students/' || e.student_id::text,
           jsonb_build_object('enrollment_id', e.id, 'student_id', e.student_id, 'course_id', e.course_id),
           'aenr:' || e.id::text,
           e.created_at
      from public.enrollments e
      join public.courses c on c.id = e.course_id
      join public.users u on u.id = e.student_id
     where e.source = 'purchase'
       and e.status = 'active'
       and e.student_id <> uid
       and e.created_at > now() - interval '7 days'
    on conflict (user_id, dedupe_key) do nothing;

    -- a question was reported (one notification per question)
    insert into public.user_notifications (user_id, kind, title, body, href, data, dedupe_key, created_at)
    select uid, 'admin_flag',
           case when g.n = 1 then 'A question was reported' else 'A question was reported ' || g.n || ' times' end,
           left(btrim(regexp_replace(coalesce(g.question_text, ''), '<[^>]*>', ' ', 'g')), 120),
           '/dashboard/admin/flags',
           jsonb_build_object('n', g.n, 'question_id', g.question_id),
           'aflag:' || g.question_id::text,
           g.latest
      from (
        select f.question_id, q.question_text, count(*)::int as n, max(f.created_at) as latest
          from public.qcm_question_flags f
          join public.qcm_questions q on q.id = f.question_id
         where f.status = 'open'
         group by f.question_id, q.question_text
      ) g
    on conflict (user_id, dedupe_key) do update
      set title = excluded.title,
          body = excluded.body,
          data = excluded.data,
          created_at = excluded.created_at,
          read_at = case when (public.user_notifications.data ->> 'n') is distinct from (excluded.data ->> 'n')
                         then null else public.user_notifications.read_at end;

    -- other admins / moderators added questions (one notification per person per day)
    insert into public.user_notifications (user_id, kind, title, body, href, data, dedupe_key, created_at)
    select uid, 'admin_new_questions',
           coalesce(nullif(a.full_name::text, ''), a.email::text, 'Someone')
             || ' added ' || g.n || case when g.n = 1 then ' question' else ' questions' end,
           case when g.pending > 0 then g.pending || ' waiting for review.' else 'All reviewed.' end,
           case when g.pending > 0 then '/dashboard/admin/qcm-review' else '/dashboard/admin/qcm' end,
           jsonb_build_object('n', g.n, 'pending', g.pending, 'author_id', g.author),
           'aq:' || g.author::text || ':' || g.d::text,
           g.latest
      from (
        select q.created_by as author,
               (q.created_at at time zone 'Africa/Algiers')::date as d,
               count(*)::int as n,
               count(*) filter (where q.is_active = false and q.reviewed_at is null)::int as pending,
               max(q.created_at) as latest
          from public.qcm_questions q
         where q.created_by is not null
           and q.created_by <> uid
           and q.created_at > now() - interval '7 days'
         group by q.created_by, (q.created_at at time zone 'Africa/Algiers')::date
      ) g
      join public.users a on a.id = g.author
    on conflict (user_id, dedupe_key) do update
      set title = excluded.title,
          body = excluded.body,
          href = excluded.href,
          data = excluded.data,
          created_at = excluded.created_at,
          read_at = case when (public.user_notifications.data ->> 'n') is distinct from (excluded.data ->> 'n')
                         then null else public.user_notifications.read_at end;
  end if;

  return (select count(*)::int from public.user_notifications n where n.user_id = uid and n.read_at is null);
end;
$$;
revoke all on function public.sync_my_notifications(boolean) from public, anon;
grant execute on function public.sync_my_notifications(boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- My notifications, newest first.
-- ---------------------------------------------------------------------------
create or replace function public.my_notifications(p_limit int default 20, p_offset int default 0, p_unread_only boolean default false)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid     uuid := auth.uid();
  v_limit int := greatest(1, least(coalesce(p_limit, 20), 100));
  v_off   int := greatest(0, coalesce(p_offset, 0));
begin
  if uid is null then
    return jsonb_build_object('unread', 0, 'total', 0, 'items', '[]'::jsonb);
  end if;
  return jsonb_build_object(
    'unread', (select count(*)::int from public.user_notifications n where n.user_id = uid and n.read_at is null),
    'total', (select count(*)::int from public.user_notifications n
               where n.user_id = uid and (not coalesce(p_unread_only, false) or n.read_at is null)),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', t.id, 'kind', t.kind, 'title', t.title, 'body', t.body, 'href', t.href,
               'data', t.data, 'created_at', t.created_at, 'read_at', t.read_at)
             order by t.created_at desc)
        from (
          select * from public.user_notifications n
           where n.user_id = uid and (not coalesce(p_unread_only, false) or n.read_at is null)
           order by n.created_at desc
           limit v_limit offset v_off
        ) t
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.my_notifications(int, int, boolean) from public, anon;
grant execute on function public.my_notifications(int, int, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Mark some (or all, when p_ids is null) of my notifications as read.
-- ---------------------------------------------------------------------------
create or replace function public.notifications_mark_read(p_ids uuid[] default null)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    return 0;
  end if;
  update public.user_notifications n
     set read_at = now()
   where n.user_id = uid and n.read_at is null
     and (p_ids is null or n.id = any (p_ids));
  return (select count(*)::int from public.user_notifications n where n.user_id = uid and n.read_at is null);
end;
$$;
revoke all on function public.notifications_mark_read(uuid[]) from public, anon;
grant execute on function public.notifications_mark_read(uuid[]) to authenticated;
