"use server";

import { revalidatePath } from "next/cache";

import { createAdminClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";

export type FreeSubResult = { ok: true } | { ok: false; error: string };

/**
 * Grant (or move) an instructor's FREE QCM subscription to a chosen faculty+year.
 * Server-side with service role (clients can't write qcm_subscriptions). Any
 * previous active instructor sub is expired first so they only hold one.
 */
export async function setInstructorFreeSub(
  facultyId: string,
  yearId: string
): Promise<FreeSubResult> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Not signed in." };
  if (!(me.role === "instructor" || me.role === "super_admin" || me.role === "admin")) {
    return { ok: false, error: "Only instructors can claim free QCM access." };
  }
  if (!facultyId || !yearId) return { ok: false, error: "Pick a faculty and year." };

  const admin = createAdminClient();
  const db = admin as unknown as {
    from: (t: string) => {
      update: (v: Record<string, unknown>) => {
        eq: (k: string, val: string) => { eq: (k: string, val: string) => Promise<{ error: unknown }> };
      };
      insert: (v: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
    };
  };

  // Expire any existing active sub for this instructor (keep just one).
  await db
    .from("qcm_subscriptions")
    .update({ status: "expired" })
    .eq("user_id", me.id)
    .eq("status", "active");

  // Far-future expiry — instructors keep access while they're instructors.
  const expires = new Date();
  expires.setFullYear(expires.getFullYear() + 5);

  const { error } = await db.from("qcm_subscriptions").insert({
    user_id: me.id,
    plan_id: null,                 // free grant — not tied to a paid plan
    faculty_id: facultyId,
    year_id: yearId,
    status: "active",
    amount: 0,
    starts_at: new Date().toISOString(),
    expires_at: expires.toISOString(),
  });

  if (error) return { ok: false, error: error.message };
  revalidatePath("/dashboard/instructor");
  return { ok: true };
}
