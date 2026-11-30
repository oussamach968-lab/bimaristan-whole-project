-- 0066_buyer_counts.sql
-- How many students already bought a course, an ebook, or the MCQ subscription
-- (shown on the buying pages). Read-only: it only counts, nothing is changed.
--   course : students with an active enrollment (paid, free, promo or pack)
--   book   : students with an active ebook purchase
--   qcm    : students who have (or had) an active MCQ subscription
create or replace function public.buyer_count(p_kind text, p_id uuid default null)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case p_kind
    when 'course' then (select count(distinct student_id)::int from public.enrollments
                        where course_id = p_id and status = 'active')
    when 'book'   then (select count(distinct student_id)::int from public.book_purchases
                        where book_id = p_id and status = 'active')
    when 'qcm'    then (select count(distinct user_id)::int from public.qcm_subscriptions
                        where status in ('active', 'expired'))
    else 0
  end;
$$;

-- only the server may call it
revoke all on function public.buyer_count(text, uuid) from public, anon, authenticated;
grant execute on function public.buyer_count(text, uuid) to service_role;
