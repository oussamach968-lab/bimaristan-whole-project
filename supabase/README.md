# Bimaristan — Supabase setup (aligned to your real 28-table schema)

These migrations layer **roles + approval + auth** onto your EXISTING schema.
They do not create your domain tables — they attach to `users`, `wallets`,
`courses`, `qcm_*`, `enrollments`, `course_purchases`, `instructor_earnings`, etc.

## 1. Environment variables
Copy `.env.local.example` → `.env.local` (project root) and fill in from
**Supabase → Project Settings → API**:
```
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...        # server-only, never shipped to the browser
```

## 2. Run the migrations — IN THIS ORDER, each on its own Run

| Order | File | What it does |
|-------|------|--------------|
| 1 | `0001a_extend_role_enum.sql` | **Run alone first.** Adds `mod` + `super_admin` to your `user_role` enum. Postgres requires this committed before use. |
| 2 | `0001b_roles_and_auth.sql` | Role helper functions, the signup→`users`/`wallets`/`student_profiles` trigger, and RLS on `users` + `wallets`. |
| 3 | `0002_content_rls.sql` | Ownership/review columns + RLS on `courses`, `course_sections`, `course_lessons`, `qcm_modules`, `qcm_questions`, `qcm_options`. Approval = `course_status 'pending_review' → 'published'`; QCM gated by `is_active`. |
| 4 | `0003_money_and_analytics_rls.sql` | RLS on `instructor_earnings`, `course_purchases`, `enrollments`, `lesson_progress`, `subscriptions`, `qcm_attempts`, `payout_requests`, profiles, catalog. |
| 5 | `0004_seed_super_admin.sql` | Promotes your first super admin (edit the email first). |

> **Important about step 1:** run `0001a` completely by itself (clear the editor,
> paste it, Run). Then run the rest. If you paste 0001a + 0001b together you'll
> get *"unsafe use of new value of enum"* — that's exactly why they're split.

## 3. Make yourself super admin
1. Sign up in the app (or Supabase → Authentication → Users → Add user) with your email.
   The trigger creates your `public.users` row as a `student`.
2. Edit `0004_seed_super_admin.sql`, set `v_email` to your email, Run it.

## 4. Your permission model (enforced in the database)

| Role | Can do |
|------|--------|
| **super_admin** (or your existing **admin**) | everything; only role that can publish courses / activate QCM modules / create staff |
| **mod** | create courses + QCM (stay `pending_review` / `is_active=false`); edit only their own un-published items |
| **instructor** | create their OWN courses + QCM (also need approval); read their own `instructor_earnings`, `course_purchases`, `enrollments`, reviews; free read of their own courses' QCM; request payouts |
| **student** | sees only `published` courses / active QCM; reads only their own wallet, purchases, attempts, progress |

Guarantees enforced in Postgres (not just UI):
- Students can't query `draft`/`pending_review` courses or inactive QCM.
- Only a super admin can move a course to `published` or activate a QCM module
  (triggers stamp `reviewed_by` / `reviewed_at`).
- Instructors can't fabricate revenue — money tables are read-only to them; all
  writes go through Edge Functions using the service role.
- Public signup can never mint an admin/super_admin.

## 5. Notes / assumptions to double-check
- I kept your original `admin` enum value and treat both `admin` and
  `super_admin` as top-level via `is_super_admin()`. If `admin` means something
  narrower to you, tell me and I'll separate them.
- Migration `0002` adds `created_by` to `courses` (yours only had
  `instructor_id`) so a mod can author a course on an instructor's behalf.
- If any policy name already exists from earlier experimentation, the
  `drop policy if exists` lines make every file safe to re-run.

## What's wired on the Next.js side
- `lib/supabase/{client,server,middleware,types,auth}.ts` — SSR clients + role helpers (read from `users`)
- `middleware.ts` — refreshes session, protects `/dashboard/*`
- `app/login/actions.ts` — `signIn` / `signUp` / `signOut`; login panel + sidebar logout wired
- Public sign-up always creates a **student**

## Next batch
- Admin **Create Mod / Instructor** flow (service-role Edge Function)
- Convert dashboard / courses / QCM / explore reads from mock files to real queries
- Money Edge Functions: `redeem-card`, `purchase-course`, `pay-subscription`
