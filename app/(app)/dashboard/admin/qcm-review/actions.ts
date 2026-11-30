"use server";

import { revalidatePath } from "next/cache";

import { createAdminClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";
import { adminDb } from "@/lib/manual-payments";
import { inScope, questionPlaces, reviewScopeFor, type ReviewScope } from "@/lib/qcm-review-loader";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ReviewResult = { ok: true } | { ok: false; error: string };

async function requireReviewer() {
  const me = await getAppUser();
  if (!me) return { ok: false as const, error: "Not signed in." };
  if (me.role !== "super_admin" && me.role !== "admin") {
    return { ok: false as const, error: "Only admins can review questions." };
  }
  const scope = await reviewScopeFor(me);
  if (scope !== "all" && scope.length === 0) {
    return { ok: false as const, error: "You are not responsible for any faculty yet. Ask the super admin to assign you one." };
  }
  return { ok: true as const, userId: me.id, scope };
}

/** Keep only the ids of questions that sit in a faculty this reviewer covers. */
async function idsInScope(ids: string[], scope: ReviewScope): Promise<string[]> {
  if (scope === "all" || ids.length === 0) return ids;
  const rows: { id: string; lesson_id: string | null; module_id: string | null }[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await adminDb().from("qcm_questions").select("id, lesson_id, module_id").in("id", ids.slice(i, i + 200));
    rows.push(...((data ?? []) as typeof rows));
  }
  const places = await questionPlaces(rows);
  return rows.filter((r) => inScope(scope, places.get(r.id)?.facultyId ?? null)).map((r) => r.id);
}

const NOT_YOURS = "This question belongs to a faculty you are not responsible for.";

/** Approve a pending question → goes live (is_active = true, stamped reviewed). */
export async function approveQuestion(questionId: string): Promise<ReviewResult> {
  const auth = await requireReviewer();
  if (!auth.ok) return auth;
  if (typeof questionId !== "string" || !UUID.test(questionId)) return { ok: false, error: "Question not found." };
  if ((await idsInScope([questionId], auth.scope)).length === 0) return { ok: false, error: NOT_YOURS };

  const admin = createAdminClient();
  const { error } = await (admin as unknown as {
    from: (t: string) => { update: (v: Record<string, unknown>) => { eq: (k: string, v: string) => Promise<{ error: { message: string } | null }> } };
  })
    .from("qcm_questions")
    .update({ is_active: true, reviewed_by: auth.userId, reviewed_at: new Date().toISOString() })
    .eq("id", questionId);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/dashboard/admin/qcm-review");
  return { ok: true };
}

/**
 * Reject a pending question. We delete it (and its options) so the mod can
 * recreate a corrected one. (Questions have no "rejected" state column.)
 */
export async function rejectQuestion(questionId: string): Promise<ReviewResult> {
  const auth = await requireReviewer();
  if (!auth.ok) return auth;
  if (typeof questionId !== "string" || !UUID.test(questionId)) return { ok: false, error: "Question not found." };
  if ((await idsInScope([questionId], auth.scope)).length === 0) return { ok: false, error: NOT_YOURS };

  const admin = createAdminClient();
  const db = admin as unknown as {
    from: (t: string) => { delete: () => { eq: (k: string, v: string) => Promise<{ error: { message: string } | null }> } };
  };

  await db.from("qcm_options").delete().eq("question_id", questionId);
  const { error } = await db.from("qcm_questions").delete().eq("id", questionId);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/dashboard/admin/qcm-review");
  return { ok: true };
}

/**
 * Approve & publish every question the admin was looking at. We publish exactly
 * the ids shown on screen (not "whatever is pending now"), so a question a
 * moderator adds a second later is never published unseen. Only questions that
 * are still waiting (inactive, not yet reviewed) are touched.
 */
export async function approveAllQuestions(
  ids: string[]
): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const auth = await requireReviewer();
  if (!auth.ok) return auth;

  const asked = Array.from(new Set((Array.isArray(ids) ? ids : []).filter((x) => typeof x === "string" && UUID.test(x))));
  if (asked.length === 0) return { ok: false, error: "Nothing to publish." };
  if (asked.length > 1000) return { ok: false, error: "Too many questions at once. Publish them in smaller groups." };
  // An admin only publishes questions of their own faculties, whatever ids are sent.
  const clean = await idsInScope(asked, auth.scope);
  if (clean.length === 0) return { ok: false, error: NOT_YOURS };

  const admin = createAdminClient();
  type Upd = {
    update: (v: Record<string, unknown>) => {
      in: (k: string, v: string[]) => {
        eq: (k: string, v: boolean) => {
          is: (k: string, v: null) => { select: (c: string) => Promise<{ data: { id: string }[] | null; error: { message: string } | null }> };
        };
      };
    };
  };
  const db = admin as unknown as { from: (t: string) => Upd };

  const now = new Date().toISOString();
  let count = 0;
  for (let i = 0; i < clean.length; i += 200) {
    const { data, error } = await db
      .from("qcm_questions")
      .update({ is_active: true, reviewed_by: auth.userId, reviewed_at: now })
      .in("id", clean.slice(i, i + 200))
      .eq("is_active", false)
      .is("reviewed_at", null)
      .select("id");
    if (error) {
      revalidatePath("/dashboard/admin/qcm-review");
      return { ok: false, error: count ? `${count} published, then it stopped: ${error.message}` : error.message };
    }
    count += data?.length ?? 0;
  }
  revalidatePath("/dashboard/admin/qcm-review");
  return { ok: true, count };
}
