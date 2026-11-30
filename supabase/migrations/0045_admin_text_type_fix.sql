-- 0045: fix for "structure of query does not match function result type".
-- Some text columns in the real database are varchar/citext, not plain text.
-- This recreates the subscriptions view and the student search with explicit
-- ::text casts. Safe to run more than once. Run AFTER 0044.
-- (No data is changed. Rollback = not needed; it only replaces 2 definitions.)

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
