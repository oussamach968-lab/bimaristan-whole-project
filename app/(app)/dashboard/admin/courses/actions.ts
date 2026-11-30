"use server";

import { revalidatePath } from "next/cache";

import { createAdminClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";

export type CourseAdminResult = { ok: true } | { ok: false; error: string };

async function requireSuperAdmin() {
  const me = await getAppUser();
  if (!me) return { ok: false as const, error: "Not signed in." };
  if (me.role !== "super_admin")
    return { ok: false as const, error: "Only a super admin can delete courses." };
  return { ok: true as const, userId: me.id };
}

/**
 * "Delete" any course (incl. the super admin's own) via soft-delete: set
 * status = 'archived'. Hides it from Explore/listings while preserving
 * enrollments, purchases and earnings (a hard delete would violate FKs).
 */
export async function deleteCourse(courseId: string): Promise<CourseAdminResult> {
  const auth = await requireSuperAdmin();
  if (!auth.ok) return auth;

  const admin = createAdminClient();
  const { error } = await (admin as unknown as {
    from: (t: string) => {
      update: (v: Record<string, unknown>) => {
        eq: (k: string, val: string) => Promise<{ error: { message: string } | null }>;
      };
    };
  })
    .from("courses")
    .update({ status: "archived" })
    .eq("id", courseId);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/dashboard/admin/courses");
  revalidatePath("/dashboard/explore");
  return { ok: true };
}

/** Set a course's boost rank and/or event discount (super admin only). */
export async function setCourseMarketing(
  courseId: string,
  boostRank: number,
  discountPercent: number,
  discountDays: number
): Promise<CourseAdminResult> {
  const auth = await requireSuperAdmin();
  if (!auth.ok) return auth;

  const pct = Math.max(0, Math.min(100, Math.round(discountPercent || 0)));
  let discountUntil: string | null = null;
  if (pct > 0 && discountDays > 0) {
    const d = new Date();
    d.setDate(d.getDate() + Math.round(discountDays));
    discountUntil = d.toISOString();
  }

  const admin = createAdminClient();
  const { error } = await (admin as unknown as {
    from: (t: string) => {
      update: (v: Record<string, unknown>) => { eq: (k: string, val: string) => Promise<{ error: { message: string } | null }> };
    };
  })
    .from("courses")
    .update({
      boost_rank: Math.max(0, Math.round(boostRank || 0)),
      discount_percent: pct > 0 ? pct : null,
      discount_until: discountUntil,
    })
    .eq("id", courseId);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/dashboard/admin/courses");
  revalidatePath("/dashboard/explore");
  return { ok: true };
}
