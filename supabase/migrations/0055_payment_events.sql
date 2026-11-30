-- 0055: one list of every confirmed payment (Step 3 of BaridiMob / CCP).
--
-- What this adds:
--   * payment_events          : one row per confirmed purchase (course, pack or
--                               MCQ subscription) with its method (wallet,
--                               slickpay, baridimob, ccp), amount, student,
--                               who receives the money and, for BaridiMob/CCP,
--                               who checked and accepted it.
--   * enrollments.paid_amount : the price of a course bought with SlickPay is
--                               remembered when the invoice is made, so the
--                               amount is known when the payment is confirmed.
--   * the subscriptions report now shows BaridiMob / CCP subscriptions as
--     "baridimob_ccp" instead of counting them as wallet, and the revenue
--     summary gets two extra columns for them.
--   * past payments that can be found are copied in once (wallet purchases,
--     approved BaridiMob/CCP payments, SlickPay subscriptions). SlickPay course
--     and pack purchases made before this update have no stored amount, so they
--     are not copied.
--
-- Safe to run more than once.
--
-- Rollback (only if needed):
--   drop table if exists public.payment_events;
--   alter table public.enrollments drop column if exists paid_amount;
--   then run 0045 and the admin_revenue_summary part of 0044 again.

alter table public.enrollments add column if not exists paid_amount numeric;

create table if not exists public.payment_events (
  id                uuid primary key default gen_random_uuid(),
  kind              text not null check (kind in ('course', 'pack', 'subscription')),
  method            text not null check (method in ('wallet', 'slickpay', 'baridimob', 'ccp')),
  student_id        uuid not null references public.users (id) on delete cascade,
  amount            numeric not null default 0,
  title             text not null,
  course_id         uuid references public.courses (id) on delete set null,
  pack_id           uuid,
  qcm_plan_id       uuid,
  faculty_id        uuid,
  payee_id          uuid references public.users (id) on delete set null,
  reviewed_by       uuid references public.users (id) on delete set null,
  manual_payment_id uuid references public.manual_payments (id) on delete set null,
  dedupe_key        text not null unique,
  created_at        timestamptz not null default now()
);

create index if not exists idx_payment_events_created on public.payment_events (created_at desc);
create index if not exists idx_payment_events_payee on public.payment_events (payee_id, created_at desc);
create index if not exists idx_payment_events_student on public.payment_events (student_id);

alter table public.payment_events enable row level security;
revoke all on public.payment_events from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Copy in past payments (only once: dedupe_key is unique)
-- ---------------------------------------------------------------------------

-- approved BaridiMob / CCP payments
insert into public.payment_events
  (kind, method, student_id, amount, title, course_id, qcm_plan_id, faculty_id, payee_id, reviewed_by, manual_payment_id, dedupe_key, created_at)
select m.kind, m.method, m.student_id, m.amount, m.title, m.course_id, m.qcm_plan_id, m.faculty_id,
       m.payee_id, m.reviewed_by, m.id, 'mp:' || m.id, coalesce(m.reviewed_at, m.created_at)
  from public.manual_payments m
 where m.status = 'approved'
on conflict (dedupe_key) do nothing;

-- wallet purchases of a single course
insert into public.payment_events
  (kind, method, student_id, amount, title, course_id, payee_id, dedupe_key, created_at)
select 'course', 'wallet', w.user_id, abs(t.amount), coalesce(c.title, 'Course'), c.id, c.instructor_id,
       'wallet:' || t.id, t.created_at
  from public.transactions t
  join public.wallets w on w.id = t.wallet_id
  left join public.courses c on c.id = t.reference_id
 where t.reference_type = 'course'
on conflict (dedupe_key) do nothing;

-- wallet purchases of a pack
insert into public.payment_events
  (kind, method, student_id, amount, title, pack_id, dedupe_key, created_at)
select 'pack', 'wallet', w.user_id, abs(t.amount), coalesce(p.title, 'Pack'), t.reference_id,
       'wallet:' || t.id, t.created_at
  from public.transactions t
  join public.wallets w on w.id = t.wallet_id
  left join public.course_packs p on p.id = t.reference_id
 where t.reference_type = 'course_pack'
on conflict (dedupe_key) do nothing;

-- wallet subscriptions
insert into public.payment_events
  (kind, method, student_id, amount, title, qcm_plan_id, faculty_id, dedupe_key, created_at)
select 'subscription', 'wallet', w.user_id, abs(t.amount), 'MCQ subscription', t.reference_id, p.faculty_id,
       'wallet:' || t.id, t.created_at
  from public.transactions t
  join public.wallets w on w.id = t.wallet_id
  left join public.qcm_plans p on p.id = t.reference_id
 where t.reference_type = 'qcm_plan'
on conflict (dedupe_key) do nothing;

-- SlickPay subscriptions (amount is stored on the subscription)
insert into public.payment_events
  (kind, method, student_id, amount, title, qcm_plan_id, faculty_id, dedupe_key, created_at)
select 'subscription', 'slickpay', s.user_id, coalesce(s.amount, 0), 'MCQ subscription', s.plan_id, s.faculty_id,
       'sub:' || s.id, coalesce(s.starts_at, s.created_at)
  from public.qcm_subscriptions s
 where s.slickpay_invoice_id is not null
   and s.status::text in ('active', 'expired')
   and coalesce(s.amount, 0) > 0
on conflict (dedupe_key) do nothing;

-- ---------------------------------------------------------------------------
-- Subscriptions report: BaridiMob / CCP is its own method
-- (same columns as 0045, only the "method" rule gains one line)
-- ---------------------------------------------------------------------------
create or replace view public.admin_subscription_facts as
select
  s.id                                         as sub_id,
  s.user_id,
  u.full_name::text                            as full_name,
  u.email::text                                as email,
  u.phone::text                                as phone,
  s.faculty_id,
  f.name::text                                 as faculty_name,
  s.year_id,
  y.label::text                                as year_label,
  coalesce(uni.university_id::text, 'faculty:' || coalesce(s.faculty_id::text, '-')) as university_key,
  coalesce(uni.name::text, f.name::text, 'Unassigned') as university_name,
  s.plan_id,
  p.duration::text                             as duration,
  coalesce(s.amount, 0)                        as amount,
  case
    when s.slickpay_invoice_id is not null then 'card'
    when exists (
      select 1 from public.manual_payments mp
       where mp.subscription_id = s.id and mp.status = 'approved'
    ) then 'baridimob_ccp'
    when coalesce(s.amount, 0) = 0 then
      case when exists (
        select 1 from public.book_tokens b
         where b.used_by = s.user_id and b.faculty_id = s.faculty_id
           and b.year_id = s.year_id and b.status = 'used'
      ) then 'book_token' else 'free' end
    else 'wallet'
  end                                          as method,
  s.status::text                               as raw_status,
  case
    when s.status::text = 'active' and s.expires_at > now() then 'active'
    when s.status::text in ('active', 'expired') then 'expired'
    else s.status::text
  end                                          as status,
  s.starts_at,
  s.expires_at,
  coalesce(r.refunded, 0)                      as refunded
from public.qcm_subscriptions s
join public.users u on u.id = s.user_id
left join public.qcm_faculties f on f.id = s.faculty_id
left join public.qcm_years y on y.id = s.year_id
left join public.qcm_plans p on p.id = s.plan_id
left join lateral (
  select pr.university_id, un.name
    from public.academic_programs pr
    join public.universities un on un.id = pr.university_id
   where pr.qcm_faculty_id = s.faculty_id
   order by pr.sort_order, un.name
   limit 1
) uni on true
left join (
  select t.reference_id, sum(t.amount) as refunded
    from public.transactions t
   where t.reference_type = 'qcm_subscription_refund'
   group by t.reference_id
) r on r.reference_id = s.id;

revoke all on public.admin_subscription_facts from public, anon, authenticated;

-- Revenue summary: same as 0044 plus manual_count / manual_amount at the end.
drop function if exists public.admin_revenue_summary(date, date);
create function public.admin_revenue_summary(p_from date default null, p_to date default null)
returns table (
  university_key  text,
  university_name text,
  active_students int,
  active_subs     int,
  expiring_30d    int,
  next_expiry     timestamptz,
  last_expiry     timestamptz,
  active_1month   int,
  active_6months  int,
  active_1year    int,
  active_other    int,
  paid_count      int,
  gross           numeric,
  refunded        numeric,
  net             numeric,
  wallet_count    int,
  wallet_amount   numeric,
  card_count      int,
  card_amount     numeric,
  free_count      int,
  manual_count    int,
  manual_amount   numeric
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.admin_role() is null then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  return query
  select
    x.university_key,
    max(x.university_name),
    (count(distinct x.user_id) filter (where x.status = 'active'))::int,
    (count(*) filter (where x.status = 'active'))::int,
    (count(*) filter (where x.status = 'active' and x.expires_at <= now() + interval '30 days'))::int,
    min(x.expires_at) filter (where x.status = 'active'),
    max(x.expires_at) filter (where x.status = 'active'),
    (count(*) filter (where x.status = 'active' and x.duration = '1month'))::int,
    (count(*) filter (where x.status = 'active' and x.duration = '6months'))::int,
    (count(*) filter (where x.status = 'active' and x.duration = '1year'))::int,
    (count(*) filter (where x.status = 'active' and x.duration is null))::int,
    (count(*) filter (where x.amount > 0 and in_range))::int,
    coalesce(sum(x.amount) filter (where x.amount > 0 and in_range), 0),
    coalesce(sum(x.refunded) filter (where x.amount > 0 and in_range), 0),
    coalesce(sum(x.amount - x.refunded) filter (where x.amount > 0 and in_range), 0),
    (count(*) filter (where x.method = 'wallet' and in_range))::int,
    coalesce(sum(x.amount) filter (where x.method = 'wallet' and in_range), 0),
    (count(*) filter (where x.method = 'card' and in_range))::int,
    coalesce(sum(x.amount) filter (where x.method = 'card' and in_range), 0),
    (count(*) filter (where x.amount = 0 and in_range))::int,
    (count(*) filter (where x.method = 'baridimob_ccp' and in_range))::int,
    coalesce(sum(x.amount) filter (where x.method = 'baridimob_ccp' and in_range), 0)
  from (
    select f.*,
           ((p_from is null or f.starts_at >= p_from::timestamptz)
            and (p_to is null or f.starts_at < (p_to + 1)::timestamptz)) as in_range
      from public.admin_subscription_facts f
     where f.status <> 'pending'
  ) x
  group by x.university_key
  order by 15 desc, 2;
end;
$$;
revoke all on function public.admin_revenue_summary(date, date) from public, anon;
grant execute on function public.admin_revenue_summary(date, date) to authenticated;

-- ---------------------------------------------------------------------------
-- Bell notifications for admins follow the faculty rules:
--   * an admin hears about new subscriptions and new questions of their own
--     faculties only, and no longer about every course purchase;
--   * the super admin gets a detailed "payment confirmed" notification for every
--     paid course / pack / subscription (written by the app), and still hears
--     about free subscriptions given to students.
-- Everything else in this function is the same as in 0050.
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
       and (
         (v_role = 'super_admin' and coalesce(s.amount, 0) = 0)
         or (v_role = 'admin' and s.faculty_id in (select fa.faculty_id from public.faculty_admins fa where fa.user_id = uid))
       )
    on conflict (user_id, dedupe_key) do nothing;

    -- (course purchases: the super admin now gets a detailed "payment confirmed" notification instead)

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
           and (
             v_role = 'super_admin'
             or exists (
               select 1
                 from public.qcm_modules m
                 join public.qcm_units un on un.id = m.unit_id
                 join public.qcm_years yy on yy.id = un.year_id
                 join public.faculty_admins fa on fa.faculty_id = yy.faculty_id and fa.user_id = uid
                where m.id = coalesce((select l.module_id from public.qcm_lessons l where l.id = q.lesson_id), q.module_id)
             )
           )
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
