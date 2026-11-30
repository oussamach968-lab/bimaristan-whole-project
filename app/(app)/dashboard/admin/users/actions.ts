"use server";

import { revalidatePath } from "next/cache";

import { createAdminClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";
import type { UserRole } from "@/lib/supabase/types";
import { adminDb, cleanAccount, getAccount, methodsOf } from "@/lib/manual-payments";

export type CreateStaffResult =
  | { ok: true; email: string; tempPassword: string }
  | { ok: false; error: string };

const STAFF_ROLES: UserRole[] = ["mod", "instructor"];

function randomPassword(len = 14): string {
  const chars =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%";
  let out = "";
  const arr = new Uint32Array(len);
  crypto.getRandomValues(arr);
  for (let i = 0; i < len; i++) out += chars[arr[i] % chars.length];
  return out;
}

/**
 * Super-admin-only: create a Mod or Instructor account.
 * Uses the service-role key (server only) to create the auth user; the
 * signup trigger then mirrors it into public.users with the chosen role.
 */
export async function createStaffUser(
  _prev: CreateStaffResult | undefined,
  formData: FormData
): Promise<CreateStaffResult> {
  // 1. Authorize: only a super admin may do this.
  const me = await getAppUser();
  if (!me || !(me.role === "super_admin" || me.role === "admin")) {
    return { ok: false, error: "Not authorized." };
  }

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const fullName = String(formData.get("full_name") ?? "").trim();
  const role = String(formData.get("role") ?? "") as UserRole;

  if (!email) return { ok: false, error: "Email is required." };
  if (!STAFF_ROLES.includes(role))
    return { ok: false, error: "Role must be mod or instructor." };

  // An instructor is paid by students (BaridiMob / CCP), so the account is required.
  let account: ReturnType<typeof cleanAccount> | null = null;
  if (role === "instructor") {
    account = cleanAccount({
      holderName: String(formData.get("holder_name") ?? ""),
      baridimobRip: String(formData.get("baridimob_rip") ?? ""),
      ccpNumber: String(formData.get("ccp_number") ?? ""),
      ccpKey: String(formData.get("ccp_key") ?? ""),
    });
    if (!account.ok) return { ok: false, error: `Payment account: ${account.error}` };
  }

  const tempPassword = randomPassword();
  const admin = createAdminClient();

  // 2. Create the auth user with role in metadata (the trigger reads it).
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: tempPassword,
    email_confirm: true,
    user_metadata: { full_name: fullName, role },
  });

  if (error) return { ok: false, error: error.message };

  if (account?.ok && data.user) {
    const { error: accErr } = await adminDb().from("staff_payment_accounts").insert({ user_id: data.user.id, ...account.value });
    if (accErr) {
      return { ok: false, error: "The account was created but its payment account could not be saved. Add it with the Payment account button on the team list." };
    }
  }

  // 3. For an instructor, ensure an instructor_profiles row exists.
  if (role === "instructor" && data.user) {
    await (admin as unknown as {
      from: (t: string) => {
        upsert: (v: Record<string, unknown>, o: { onConflict: string }) => Promise<unknown>;
      };
    })
      .from("instructor_profiles")
      .upsert({ user_id: data.user.id }, { onConflict: "user_id" });
  }

  revalidatePath("/dashboard/admin/users");
  return { ok: true, email, tempPassword };
}

/* ------------------------- Edit / delete staff ---------------------------- */

export type ManageResult = { ok: true } | { ok: false; error: string };

const EDITABLE_ROLES: UserRole[] = ["mod", "instructor", "admin", "super_admin"];
const EDITABLE_STATUS = ["active", "suspended", "pending"];

async function requireSuperAdmin() {
  const me = await getAppUser();
  if (!me) return { ok: false as const, error: "Not signed in." };
  // Only a super_admin may edit/delete other staff (admins can't remove admins).
  if (me.role !== "super_admin") {
    return { ok: false as const, error: "Only a super admin can manage team members." };
  }
  return { ok: true as const, userId: me.id };
}

/** Update a staff member's role and/or status. */
export async function updateStaff(
  targetUserId: string,
  role: string,
  status: string
): Promise<ManageResult> {
  const auth = await requireSuperAdmin();
  if (!auth.ok) return auth;
  if (targetUserId === auth.userId)
    return { ok: false, error: "You can't change your own role here." };
  if (!EDITABLE_ROLES.includes(role as UserRole))
    return { ok: false, error: "Invalid role." };
  if (!EDITABLE_STATUS.includes(status))
    return { ok: false, error: "Invalid status." };

  const admin = createAdminClient();

  // Becoming an admin or an instructor means students can pay this person, so the
  // BaridiMob / CCP account must exist first (only checked when the role really changes).
  if (role === "admin" || role === "instructor") {
    const { data: cur } = await adminDb().from("users").select("role").eq("id", targetUserId).maybeSingle();
    const currentRole = (cur as { role: string } | null)?.role;
    if (currentRole !== role && methodsOf(await getAccount(targetUserId)).length === 0) {
      return { ok: false, error: "First add this person's BaridiMob / CCP account (the Payment account link under their name), then change the role." };
    }
  }

  const { error } = await (admin as unknown as {
    from: (t: string) => {
      update: (v: Record<string, unknown>) => { eq: (k: string, val: string) => Promise<{ error: { message: string } | null }> };
    };
  })
    .from("users")
    .update({ role, status })
    .eq("id", targetUserId);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/dashboard/admin/users");
  return { ok: true };
}

/**
 * "Delete" a staff member safely via SOFT-DELETE:
 *   - reassign their CONTENT authorship to the acting super admin (so courses
 *     and QCM content keep working and aren't orphaned)
 *   - mark the user status = 'deleted' so they can no longer log in or appear
 *     in active lists
 *   - all FINANCIAL records (wallet, transactions, purchases, earnings,
 *     payouts, enrollments, subscriptions, attempts) are LEFT INTACT for
 *     accounting integrity. We do NOT hard-delete the row (many tables
 *     reference users and erasing them would destroy financial history).
 */
export async function deleteStaff(targetUserId: string): Promise<ManageResult> {
  const auth = await requireSuperAdmin();
  if (!auth.ok) return auth;
  if (targetUserId === auth.userId)
    return { ok: false, error: "You can't delete your own account." };

  const admin = createAdminClient();
  const db = admin as unknown as {
    from: (t: string) => {
      update: (v: Record<string, unknown>) => { eq: (k: string, val: string) => Promise<{ error: { message: string } | null }> };
    };
  };

  // 1. Reassign content authorship to the super admin (best-effort per table).
  await db.from("courses").update({ instructor_id: auth.userId }).eq("instructor_id", targetUserId);
  await db.from("courses").update({ created_by: auth.userId }).eq("created_by", targetUserId);
  for (const table of [
    "qcm_faculties",
    "qcm_years",
    "qcm_units",
    "qcm_modules",
    "qcm_lessons",
    "qcm_questions",
    "qcm_plans",
  ]) {
    await db.from(table).update({ created_by: auth.userId }).eq("created_by", targetUserId);
  }

  // 2. Soft-delete: mark the user as deleted (keeps all financial records).
  const { error } = await db
    .from("users")
    .update({ status: "deleted" })
    .eq("id", targetUserId);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/dashboard/admin/users");
  return { ok: true };
}
