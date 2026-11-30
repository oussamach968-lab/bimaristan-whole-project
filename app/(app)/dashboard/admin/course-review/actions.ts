"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";

export type ReviewResult = { ok: true } | { ok: false; error: string };

async function requireReviewer() {
  const me = await getAppUser();
  if (!me) return { ok: false as const, error: "Not signed in." };
  if (me.role === "super_admin" || me.role === "admin") {
    return { ok: true as const, userId: me.id };
  }
  return { ok: false as const, error: "Not authorized to review courses." };
}

/** Approve a pending course → published. */
export async function approveCourse(courseId: string): Promise<ReviewResult> {
  const auth = await requireReviewer();
  if (!auth.ok) return auth;

  const supabase = await createClient();
  const { error } = await (supabase as unknown as {
    from: (t: string) => {
      update: (v: Record<string, unknown>) => { eq: (k: string, val: string) => Promise<{ error: { message: string } | null }> };
    };
  })
    .from("courses")
    .update({
      status: "published",
      published_at: new Date().toISOString(),
      reviewed_by: auth.userId,
      reviewed_at: new Date().toISOString(),
      reject_reason: null,
    })
    .eq("id", courseId);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/dashboard/admin/course-review");
  return { ok: true };
}

/** Reject a pending course → back to draft, with a reason. */
export async function rejectCourse(courseId: string, reason: string): Promise<ReviewResult> {
  const auth = await requireReviewer();
  if (!auth.ok) return auth;
  if (!reason.trim()) return { ok: false, error: "Please give a rejection reason." };

  const supabase = await createClient();
  const { error } = await (supabase as unknown as {
    from: (t: string) => {
      update: (v: Record<string, unknown>) => { eq: (k: string, val: string) => Promise<{ error: { message: string } | null }> };
    };
  })
    .from("courses")
    .update({
      status: "draft",
      reviewed_by: auth.userId,
      reviewed_at: new Date().toISOString(),
      reject_reason: reason.trim(),
    })
    .eq("id", courseId);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/dashboard/admin/course-review");
  return { ok: true };
}
