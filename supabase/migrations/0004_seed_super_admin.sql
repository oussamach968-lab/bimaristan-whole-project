-- ============================================================================
-- 0004_seed_super_admin.sql
-- Promotes your FIRST super admin. There's no UI path to create one (the
-- signup trigger refuses that role), so the first is set by hand.
--
-- HOW TO USE:
--   1. Sign up / create your account first (via the app or
--      Supabase > Authentication > Users > Add user) using your email.
--      That fires the trigger and creates your public.users row as a student.
--   2. Put that email below and run this file.
-- ============================================================================

do $$
declare
  v_email text := 'CHANGE_ME@bimaristan.dz';   -- <-- set your admin email
  v_id    uuid;
begin
  select id into v_id from auth.users where email = v_email;

  if v_id is null then
    raise notice 'No auth user with email % — create the account first, then re-run.', v_email;
    return;
  end if;

  -- Make sure a public.users row exists (in case the trigger ran before this).
  insert into public.users (id, email, full_name, role, status)
  values (v_id, v_email, 'Super Admin', 'super_admin', 'active')
  on conflict (id) do update
    set role = 'super_admin', status = 'active';

  raise notice 'Promoted % to super_admin.', v_email;
end $$;
