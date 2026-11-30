-- ============================================================================
-- 0044_admin_students_revenue.sql
-- Admin tools (Block 3):
--   1. Student lookup  (search + one-student detail page)
--   2. Subscription edit (end date, status, plan) and free grants
--   3. Wallet adjust (credit / debit) and subscription refund to wallet
--   4. Revenue report per university (+ rows for CSV export)
--
-- SAFETY
--   * Nothing here changes the MCQ subscription purchase flow. It only READS
--     qcm_subscriptions / wallets / transactions, except in the admin
--     functions below, which are the only new writers.
--   * Every function checks the CALLER's role inside the database
--     (admin / super_admin; money functions: super_admin only), so a student
--     can never call them, even with a hand-made request.
--   * Every change is written to admin_audit_log (who, what, why, when).
--   * Run AFTER 0043. Safe to run twice.
--
-- HOW THE PAYMENT METHOD IS WORKED OUT (no column needed on the subscription):
--   has a SlickPay invoice id ............. card
--   amount 0 and a used book token ........ book_token
--   amount 0 otherwise (instructor/admin) . free
--   amount > 0 and no invoice ............. wallet
--
-- ROLLBACK (if ever needed):
--   drop function if exists public.admin_search_students(text,int);
--   drop function if exists public.admin_student_detail(uuid);
--   drop function if exists public.admin_wallet_adjust(uuid,text,numeric,text);
--   drop function if exists public.admin_refund_subscription(uuid,numeric,boolean,text);
--   drop function if exists public.admin_update_subscription(uuid,text,timestamptz,uuid,text);
--   drop function if exists public.admin_grant_subscription(uuid,uuid,timestamptz,text);
--   drop function if exists public.admin_revenue_summary(date,date);
--   drop function if exists public.admin_subscription_report(text,text,text,date,date,int,int,int);
--   drop view  if exists public.admin_subscription_facts;
--   drop function if exists public.admin_role();
--   drop table if exists public.admin_audit_log;
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 0. The wallet ledger needs two transaction types for admin actions.
--    (Only added if they are missing; existing values are untouched.)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_type where typname = 'txn_type' and typtype = 'e') then
    if not exists (
      select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid
       where t.typname = 'txn_type' and e.enumlabel = 'refund'
    ) then
      alter type public.txn_type add value 'refund';
    end if;
    if not exists (
      select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid
       where t.typname = 'txn_type' and e.enumlabel = 'adjustment'
    ) then
      alter type public.txn_type add value 'adjustment';
    end if;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Audit log (only the functions below can read or write it)
-- ---------------------------------------------------------------------------
create table if not exists public.admin_audit_log (
  id             uuid primary key default gen_random_uuid(),
  admin_id       uuid references public.users (id) on delete set null,
  action         text not null,
  target_user_id uuid references public.users (id) on delete set null,
  target_id      uuid,
  details        jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now()
);
create index if not exists idx_admin_audit_target
  on public.admin_audit_log (target_user_id, created_at desc);

alter table public.admin_audit_log enable row level security;
revoke all on public.admin_audit_log from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Who is calling?  'admin' | 'super_admin' | NULL (everyone else)
-- ---------------------------------------------------------------------------
create or replace function public.admin_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select u.role::text
    from public.users u
   where u.id = auth.uid()
     and u.role::text in ('admin', 'super_admin')
     and u.status::text = 'active'
$$;
revoke all on function public.admin_role() from public, anon;
grant execute on function public.admin_role() to authenticated;

-- ---------------------------------------------------------------------------
-- 3. One row per (non-deleted) subscription with everything derived.
--    Not readable by app users: only the SECURITY DEFINER functions use it.
-- ---------------------------------------------------------------------------
drop view if exists public.admin_subscription_facts;
create view public.admin_subscription_facts as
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

-- ---------------------------------------------------------------------------
-- 4. Student search
-- ---------------------------------------------------------------------------
create or replace function public.admin_search_students(p_q text default '', p_limit int default 25)
returns table (
  id             uuid,
  full_name      text,
  email          text,
  phone          text,
  role           text,
  status         text,
  created_at     timestamptz,
  wallet_balance numeric,
  active_subs    int
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_q      text := btrim(coalesce(p_q, ''));
  v_like   text;
  v_digits text;
  v_limit  int  := greatest(1, least(coalesce(p_limit, 25), 50));
begin
  if public.admin_role() is null then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  v_like   := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  v_digits := regexp_replace(v_q, '[^0-9]', '', 'g');

  return query
  select u.id, u.full_name::text, u.email::text, u.phone::text, u.role::text, u.status::text, u.created_at,
         coalesce(w.balance, 0)::numeric,
         (select count(*)::int from public.qcm_subscriptions s
           where s.user_id = u.id and s.status::text = 'active' and s.expires_at > now())
    from public.users u
    left join public.wallets w on w.user_id = u.id
   where v_q = ''
      or u.full_name ilike v_like escape '\'
      or u.email     ilike v_like escape '\'
      or (length(v_digits) >= 3
          and regexp_replace(coalesce(u.phone, ''), '[^0-9]', '', 'g') like '%' || v_digits || '%')
   order by u.created_at desc nulls last, u.full_name
   limit v_limit;
end;
$$;
revoke all on function public.admin_search_students(text, int) from public, anon;
grant execute on function public.admin_search_students(text, int) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. One student, everything an admin needs on a single page
-- ---------------------------------------------------------------------------
create or replace function public.admin_student_detail(p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role    text := public.admin_role();
  v_profile jsonb;
  v_wallet  jsonb;
  v_subs    jsonb;
  v_txns    jsonb;
  v_audit   jsonb;
begin
  if v_role is null then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  select jsonb_build_object(
           'id', u.id, 'full_name', u.full_name, 'email', u.email, 'phone', u.phone,
           'role', u.role::text, 'status', u.status::text, 'created_at', u.created_at,
           'university', un.name, 'discipline', d.name, 'year', py.label)
    into v_profile
    from public.users u
    left join public.student_profiles sp on sp.user_id = u.id
    left join public.academic_programs ap on ap.id = sp.program_id
    left join public.universities un on un.id = ap.university_id
    left join public.academic_disciplines d on d.id = ap.discipline_id
    left join public.program_years py on py.id = sp.program_year_id
   where u.id = p_user;

  if v_profile is null then
    return jsonb_build_object('ok', false, 'error', 'Student not found.');
  end if;

  select jsonb_build_object('balance', w.balance, 'currency', coalesce(nullif(btrim(w.currency), ''), 'DZD'), 'status', w.status::text)
    into v_wallet
    from public.wallets w where w.user_id = p_user;

  select coalesce(jsonb_agg(jsonb_build_object(
           'sub_id', x.sub_id, 'university', x.university_name, 'faculty', x.faculty_name,
           'year', x.year_label, 'duration', x.duration, 'amount', x.amount,
           'method', x.method, 'status', x.status, 'raw_status', x.raw_status,
           'starts_at', x.starts_at, 'expires_at', x.expires_at, 'refunded', x.refunded,
           'plan_id', x.plan_id, 'has_plan', x.plan_id is not null)
         order by x.starts_at desc nulls last, x.expires_at desc nulls last), '[]'::jsonb)
    into v_subs
    from public.admin_subscription_facts x where x.user_id = p_user;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', t.id, 'type', t.type::text, 'amount', t.amount, 'balance_after', t.balance_after,
           'description', t.description, 'created_at', t.created_at) order by t.created_at desc), '[]'::jsonb)
    into v_txns
    from (select t0.* from public.transactions t0
            join public.wallets w on w.id = t0.wallet_id
           where w.user_id = p_user
           order by t0.created_at desc limit 30) t;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', a.id, 'action', a.action, 'details', a.details, 'created_at', a.created_at,
           'admin', coalesce(au.full_name, au.email, 'Admin')) order by a.created_at desc), '[]'::jsonb)
    into v_audit
    from (select a0.* from public.admin_audit_log a0
           where a0.target_user_id = p_user order by a0.created_at desc limit 20) a
    left join public.users au on au.id = a.admin_id;

  return jsonb_build_object('ok', true, 'viewer_role', v_role, 'profile', v_profile,
                            'wallet', v_wallet, 'subscriptions', v_subs,
                            'transactions', v_txns, 'audit', v_audit);
end;
$$;
revoke all on function public.admin_student_detail(uuid) from public, anon;
grant execute on function public.admin_student_detail(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Wallet adjust (super_admin only): credit or debit with a required reason
-- ---------------------------------------------------------------------------
create or replace function public.admin_wallet_adjust(
  p_user   uuid,
  p_kind   text,       -- 'credit' | 'debit'
  p_amount numeric,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role   text := public.admin_role();
  v_wallet record;
  v_signed numeric;
  v_new    numeric;
  v_txn    uuid;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if v_role is null then
    return jsonb_build_object('ok', false, 'error', 'Not authorized.');
  end if;
  if v_role <> 'super_admin' then
    return jsonb_build_object('ok', false, 'error', 'Only a super admin can change wallet balances.');
  end if;
  if p_kind not in ('credit', 'debit') then
    return jsonb_build_object('ok', false, 'error', 'Choose credit or debit.');
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 1000000 then
    return jsonb_build_object('ok', false, 'error', 'Enter an amount between 1 and 1,000,000 DZD.');
  end if;
  if length(v_reason) < 3 then
    return jsonb_build_object('ok', false, 'error', 'Please write a reason (at least 3 characters).');
  end if;
  if not exists (select 1 from public.users where id = p_user) then
    return jsonb_build_object('ok', false, 'error', 'Student not found.');
  end if;

  select * into v_wallet from public.wallets where user_id = p_user for update;
  if not found then
    insert into public.wallets (user_id, balance, currency, status)
    values (p_user, 0, 'DZD', 'active')
    returning * into v_wallet;
  end if;

  v_signed := case when p_kind = 'credit' then p_amount else -p_amount end;
  if v_wallet.balance + v_signed < 0 then
    return jsonb_build_object('ok', false,
      'error', 'The balance is only ' || v_wallet.balance::text || ' DZD, so that debit is too large.');
  end if;

  update public.wallets
     set balance = balance + v_signed, updated_at = now()
   where id = v_wallet.id
   returning balance into v_new;

  insert into public.transactions
    (wallet_id, type, status, amount, balance_after, reference_type, reference_id, description, created_by)
  values
    (v_wallet.id, 'adjustment', 'completed', v_signed, v_new, 'admin_adjustment', null,
     'Admin ' || p_kind || ': ' || v_reason, auth.uid())
  returning id into v_txn;

  insert into public.admin_audit_log (admin_id, action, target_user_id, target_id, details)
  values (auth.uid(), 'wallet_' || p_kind, p_user, v_txn,
          jsonb_build_object('amount', p_amount, 'reason', v_reason,
                             'balance_before', v_wallet.balance, 'balance_after', v_new));

  return jsonb_build_object('ok', true, 'balance', v_new);
end;
$$;
revoke all on function public.admin_wallet_adjust(uuid, text, numeric, text) from public, anon;
grant execute on function public.admin_wallet_adjust(uuid, text, numeric, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Refund a subscription payment to the student's wallet (super_admin only)
-- ---------------------------------------------------------------------------
create or replace function public.admin_refund_subscription(
  p_sub    uuid,
  p_amount numeric,
  p_cancel boolean,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role       text := public.admin_role();
  v_sub        record;
  v_refunded   numeric;
  v_refundable numeric;
  v_wallet     record;
  v_new        numeric;
  v_reason     text := btrim(coalesce(p_reason, ''));
begin
  if v_role is null then
    return jsonb_build_object('ok', false, 'error', 'Not authorized.');
  end if;
  if v_role <> 'super_admin' then
    return jsonb_build_object('ok', false, 'error', 'Only a super admin can refund payments.');
  end if;
  if length(v_reason) < 3 then
    return jsonb_build_object('ok', false, 'error', 'Please write a reason (at least 3 characters).');
  end if;
  if p_amount is null or p_amount <= 0 then
    return jsonb_build_object('ok', false, 'error', 'Enter a refund amount above 0.');
  end if;

  -- Lock the subscription so two refunds can never overlap.
  select * into v_sub from public.qcm_subscriptions where id = p_sub for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Subscription not found.');
  end if;
  if v_sub.status::text = 'pending' then
    return jsonb_build_object('ok', false, 'error', 'That subscription was never paid.');
  end if;
  if coalesce(v_sub.amount, 0) <= 0 then
    return jsonb_build_object('ok', false, 'error', 'This was a free subscription, so there is nothing to refund.');
  end if;

  select coalesce(sum(t.amount), 0) into v_refunded
    from public.transactions t
   where t.reference_type = 'qcm_subscription_refund' and t.reference_id = p_sub;
  v_refundable := v_sub.amount - v_refunded;
  if p_amount > v_refundable then
    return jsonb_build_object('ok', false,
      'error', 'You can refund at most ' || v_refundable::text || ' DZD for this subscription.');
  end if;

  select * into v_wallet from public.wallets where user_id = v_sub.user_id for update;
  if not found then
    insert into public.wallets (user_id, balance, currency, status)
    values (v_sub.user_id, 0, 'DZD', 'active')
    returning * into v_wallet;
  end if;

  update public.wallets
     set balance = balance + p_amount, updated_at = now()
   where id = v_wallet.id
   returning balance into v_new;

  insert into public.transactions
    (wallet_id, type, status, amount, balance_after, reference_type, reference_id, description, created_by)
  values
    (v_wallet.id, 'refund', 'completed', p_amount, v_new, 'qcm_subscription_refund', p_sub,
     'Subscription refund: ' || v_reason, auth.uid());

  if coalesce(p_cancel, false) then
    update public.qcm_subscriptions set status = 'canceled' where id = p_sub;
  end if;

  insert into public.admin_audit_log (admin_id, action, target_user_id, target_id, details)
  values (auth.uid(), 'subscription_refund', v_sub.user_id, p_sub,
          jsonb_build_object('amount', p_amount, 'reason', v_reason, 'canceled', coalesce(p_cancel, false),
                             'paid', v_sub.amount, 'already_refunded', v_refunded, 'balance_after', v_new));

  return jsonb_build_object('ok', true, 'balance', v_new, 'refundable_left', v_refundable - p_amount);
end;
$$;
revoke all on function public.admin_refund_subscription(uuid, numeric, boolean, text) from public, anon;
grant execute on function public.admin_refund_subscription(uuid, numeric, boolean, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Edit a subscription: end date, status, plan (admin or super_admin)
-- ---------------------------------------------------------------------------
create or replace function public.admin_update_subscription(
  p_sub        uuid,
  p_status     text,          -- null = unchanged; 'active' | 'canceled' | 'expired'
  p_expires_at timestamptz,   -- null = unchanged
  p_plan_id    uuid,          -- null = unchanged
  p_reason     text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sub     record;
  v_plan    record;
  v_reason  text := btrim(coalesce(p_reason, ''));
  v_exp     timestamptz;
  v_before  jsonb;
begin
  if public.admin_role() is null then
    return jsonb_build_object('ok', false, 'error', 'Not authorized.');
  end if;
  if length(v_reason) < 3 then
    return jsonb_build_object('ok', false, 'error', 'Please write a reason (at least 3 characters).');
  end if;
  if p_status is not null and p_status not in ('active', 'canceled', 'expired') then
    return jsonb_build_object('ok', false, 'error', 'Unknown status.');
  end if;
  if p_status is null and p_expires_at is null and p_plan_id is null then
    return jsonb_build_object('ok', false, 'error', 'Nothing to change.');
  end if;

  select * into v_sub from public.qcm_subscriptions where id = p_sub for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Subscription not found.');
  end if;

  if p_expires_at is not null
     and (p_expires_at > now() + interval '10 years' or p_expires_at < now() - interval '10 years') then
    return jsonb_build_object('ok', false, 'error', 'That end date looks wrong.');
  end if;

  v_before := jsonb_build_object('status', v_sub.status::text, 'expires_at', v_sub.expires_at,
                                 'plan_id', v_sub.plan_id, 'faculty_id', v_sub.faculty_id, 'year_id', v_sub.year_id);
  v_exp := coalesce(p_expires_at, v_sub.expires_at);

  if p_plan_id is not null then
    select * into v_plan from public.qcm_plans where id = p_plan_id;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'That plan does not exist.');
    end if;
    update public.qcm_subscriptions
       set plan_id = v_plan.id, faculty_id = v_plan.faculty_id, year_id = v_plan.year_id
     where id = p_sub;
  end if;

  if p_status = 'active' then
    if v_exp is null or v_exp <= now() then
      return jsonb_build_object('ok', false, 'error', 'To make it active, set an end date in the future.');
    end if;
    update public.qcm_subscriptions
       set status = 'active', starts_at = coalesce(starts_at, now()), expires_at = v_exp
     where id = p_sub;
  elsif p_status is not null then
    update public.qcm_subscriptions
       set status = p_status::public.qcm_sub_status,
           expires_at = case when p_status = 'expired' and (v_exp is null or v_exp > now()) then now() else v_exp end
     where id = p_sub;
  elsif p_expires_at is not null then
    update public.qcm_subscriptions set expires_at = p_expires_at where id = p_sub;
  end if;

  insert into public.admin_audit_log (admin_id, action, target_user_id, target_id, details)
  values (auth.uid(), 'subscription_edit', v_sub.user_id, p_sub,
          jsonb_build_object('reason', v_reason, 'before', v_before,
                             'new_status', p_status, 'new_expires_at', p_expires_at, 'new_plan_id', p_plan_id));

  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.admin_update_subscription(uuid, text, timestamptz, uuid, text) from public, anon;
grant execute on function public.admin_update_subscription(uuid, text, timestamptz, uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 9. Give a student a subscription for free (admin or super_admin)
-- ---------------------------------------------------------------------------
create or replace function public.admin_grant_subscription(
  p_user       uuid,
  p_plan       uuid,
  p_expires_at timestamptz,   -- null = plan length
  p_reason     text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan   record;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_exp    timestamptz;
  v_id     uuid;
begin
  if public.admin_role() is null then
    return jsonb_build_object('ok', false, 'error', 'Not authorized.');
  end if;
  if length(v_reason) < 3 then
    return jsonb_build_object('ok', false, 'error', 'Please write a reason (at least 3 characters).');
  end if;
  if not exists (select 1 from public.users where id = p_user) then
    return jsonb_build_object('ok', false, 'error', 'Student not found.');
  end if;
  select * into v_plan from public.qcm_plans where id = p_plan;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Pick a plan.');
  end if;
  if exists (
    select 1 from public.qcm_subscriptions s
     where s.user_id = p_user and s.faculty_id = v_plan.faculty_id and s.year_id = v_plan.year_id
       and s.status::text = 'active' and s.expires_at > now()
  ) then
    return jsonb_build_object('ok', false,
      'error', 'This student already has an active subscription for that year. Edit it instead.');
  end if;

  v_exp := coalesce(p_expires_at, now() + make_interval(days =>
             case v_plan.duration::text when '1month' then 30 when '6months' then 182 else 365 end));
  if v_exp <= now() or v_exp > now() + interval '10 years' then
    return jsonb_build_object('ok', false, 'error', 'That end date looks wrong.');
  end if;

  insert into public.qcm_subscriptions
    (user_id, plan_id, faculty_id, year_id, status, amount, starts_at, expires_at)
  values
    (p_user, v_plan.id, v_plan.faculty_id, v_plan.year_id, 'active', 0, now(), v_exp)
  returning id into v_id;

  insert into public.admin_audit_log (admin_id, action, target_user_id, target_id, details)
  values (auth.uid(), 'subscription_grant', p_user, v_id,
          jsonb_build_object('reason', v_reason, 'plan_id', v_plan.id, 'expires_at', v_exp));

  return jsonb_build_object('ok', true, 'sub_id', v_id);
end;
$$;
revoke all on function public.admin_grant_subscription(uuid, uuid, timestamptz, text) from public, anon;
grant execute on function public.admin_grant_subscription(uuid, uuid, timestamptz, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 10. Revenue per university
--     Active numbers are "as of now". Money numbers cover subscriptions that
--     STARTED inside [p_from, p_to] (no dates = all time).
-- ---------------------------------------------------------------------------
create or replace function public.admin_revenue_summary(p_from date default null, p_to date default null)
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
  free_count      int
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
    (count(*) filter (where x.amount = 0 and in_range))::int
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
-- 11. Subscription rows for the detail table and the CSV export
-- ---------------------------------------------------------------------------
create or replace function public.admin_subscription_report(
  p_university  text default null,   -- university_key from the summary
  p_status      text default null,   -- active | expired | canceled
  p_method      text default null,   -- wallet | card | book_token | free
  p_from        date default null,
  p_to          date default null,
  p_ending_days int  default null,   -- active ones ending within N days
  p_limit       int  default 50,
  p_offset      int  default 0
)
returns table (
  sub_id          uuid,
  user_id         uuid,
  full_name       text,
  email           text,
  phone           text,
  university_name text,
  faculty_name    text,
  year_label      text,
  duration        text,
  amount          numeric,
  refunded        numeric,
  method          text,
  status          text,
  starts_at       timestamptz,
  expires_at      timestamptz,
  days_left       int,
  total_count     bigint
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limit  int := greatest(1, least(coalesce(p_limit, 50), 1000));
  v_offset int := greatest(0, coalesce(p_offset, 0));
begin
  if public.admin_role() is null then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  return query
  select f.sub_id, f.user_id, f.full_name, f.email, f.phone, f.university_name, f.faculty_name,
         f.year_label, f.duration, f.amount, f.refunded, f.method, f.status, f.starts_at, f.expires_at,
         case when f.status = 'active' then greatest(0, ceil(extract(epoch from (f.expires_at - now())) / 86400.0))::int end,
         count(*) over ()
    from public.admin_subscription_facts f
   where f.status <> 'pending'
     and (p_university is null or p_university = '' or f.university_key = p_university)
     and (p_status is null or p_status in ('', 'all') or f.status = p_status)
     and (p_method is null or p_method in ('', 'all') or f.method = p_method)
     and (p_from is null or f.starts_at >= p_from::timestamptz)
     and (p_to is null or f.starts_at < (p_to + 1)::timestamptz)
     and (p_ending_days is null
          or (f.status = 'active' and f.expires_at <= now() + make_interval(days => p_ending_days)))
   order by case when p_ending_days is not null then f.expires_at end asc nulls last,
            f.starts_at desc nulls last, f.sub_id
   limit v_limit offset v_offset;
end;
$$;
revoke all on function public.admin_subscription_report(text, text, text, date, date, int, int, int) from public, anon;
grant execute on function public.admin_subscription_report(text, text, text, date, date, int, int, int) to authenticated;

commit;
