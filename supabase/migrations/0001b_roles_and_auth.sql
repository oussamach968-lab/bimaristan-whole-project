-- ============================================================================
-- 0001b_roles_and_auth.sql
-- Wires Supabase Auth to your `users` table and adds the role-helper functions
-- the RLS policies depend on.
--
-- PREREQUISITE: run 0001a_extend_role_enum.sql FIRST (it commits the new enum
-- values 'mod' + 'super_admin' so this file can use them).
--
-- Matched to your real schema:
--   users(id, email, phone, full_name, role user_role, status user_status, ...)
--   wallets(id, user_id, balance, currency, status, ...)
--   student_profiles(user_id, ...)
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Role-helper functions  (SECURITY DEFINER so policies can call them
--    without recursive RLS on `users`).
-- ---------------------------------------------------------------------------
create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.users where id = auth.uid();
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() in ('super_admin', 'admin'), false);
$$;

-- Content team = anyone who can author courses / MCQs.
create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    public.current_user_role() in ('super_admin', 'admin', 'mod', 'instructor'),
    false
  );
$$;

create or replace function public.is_instructor()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() = 'instructor', false);
$$;

-- ---------------------------------------------------------------------------
-- 2. Signup -> create app rows.
--    When Supabase Auth creates an auth.users row, mirror it into public.users
--    and provision the student's wallet + profile. Staff are created by an
--    admin (next batch) passing role in metadata; the trigger refuses to mint
--    a super_admin/admin from public signup.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
begin
  v_role := case
    when (new.raw_user_meta_data ->> 'role') in ('mod', 'instructor', 'student')
      then (new.raw_user_meta_data ->> 'role')::public.user_role
    else 'student'::public.user_role
  end;

  insert into public.users (id, email, full_name, role, status)
  values (
    new.id,
    new.email::text,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    v_role,
    'active'
  )
  on conflict (id) do nothing;

  -- Every user gets a wallet.
  insert into public.wallets (user_id, balance, currency, status)
  values (new.id, 0, 'DZD', 'active')
  on conflict do nothing;

  -- Students get a student profile row.
  if v_role = 'student' then
    insert into public.student_profiles (user_id)
    values (new.id)
    on conflict do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 3. RLS on users
-- ---------------------------------------------------------------------------
alter table public.users enable row level security;

drop policy if exists "users_select_self" on public.users;
create policy "users_select_self"
  on public.users for select
  using (id = auth.uid());

drop policy if exists "users_select_admin" on public.users;
create policy "users_select_admin"
  on public.users for select
  using (public.is_super_admin());

-- Instructor identities are readable (course pages, review attribution).
drop policy if exists "users_select_instructors" on public.users;
create policy "users_select_instructors"
  on public.users for select
  using (role = 'instructor');

-- A user may edit their own name/phone but NOT their own role or status.
drop policy if exists "users_update_self" on public.users;
create policy "users_update_self"
  on public.users for update
  using (id = auth.uid())
  with check (
    id = auth.uid()
    and role   = (select role   from public.users where id = auth.uid())
    and status = (select status from public.users where id = auth.uid())
  );

-- Super admin can update anyone (promote, suspend, etc.).
drop policy if exists "users_update_admin" on public.users;
create policy "users_update_admin"
  on public.users for update
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- Inserts come only from the signup trigger (service role). No client INSERT.

-- ---------------------------------------------------------------------------
-- 4. RLS on wallets — a user sees only their own wallet; admin sees all.
--    (Balance is written by Edge Functions via the service role, which
--     bypasses RLS, so no client UPDATE policy is granted.)
-- ---------------------------------------------------------------------------
alter table public.wallets enable row level security;

drop policy if exists "wallets_select_own" on public.wallets;
create policy "wallets_select_own"
  on public.wallets for select
  using (user_id = auth.uid() or public.is_super_admin());
