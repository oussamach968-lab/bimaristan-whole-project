"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/supabase/auth";
import { adminDb } from "@/lib/manual-payments";
import { getStudentPlanScope } from "@/lib/subscription-scope";
import { DURATION_DAYS, DURATION_LABEL, type PlanDuration } from "@/lib/subscription-types";

type Result = { ok: true } | { ok: false; error: string };

/** Take one subscription from an ambassador's prepaid link. */
export async function claimGift(token: string): Promise<Result> {
  const me = await requireUser();
  if (!/^[a-z0-9]{10,40}$/.test(token)) return { ok: false, error: "This link is not valid." };
  const db = adminDb();
  const { data } = await db.from("ambassador_grants").select("id, ambassador_id, duration, seats, used, active, expires_at").eq("token", token).maybeSingle();
  const g = data as { id: string; ambassador_id: string; duration: PlanDuration; seats: number; used: number; active: boolean; expires_at: string | null } | null;
  if (!g || !g.active) return { ok: false, error: "This link is not valid any more." };

  const scope = await getStudentPlanScope(me.id);
  if (scope.state === "incomplete") return { ok: false, error: "Please complete your academic profile first (Settings), then open the link again." };
  if (scope.state !== "ok") return { ok: false, error: "MCQ subscriptions aren't available for your year yet." };

  const now = new Date();
  const { data: subs } = await db.from("qcm_subscriptions").select("id, expires_at").eq("user_id", me.id).eq("status", "active");
  if (((subs ?? []) as { expires_at: string | null }[]).some((s) => !s.expires_at || new Date(s.expires_at) > now)) {
    return { ok: false, error: "You already have an active MCQ subscription. Keep this link for a friend!" };
  }
  const { data: plans } = await db.from("qcm_plans").select("id, faculty_id, year_id, duration").eq("faculty_id", scope.facultyId).eq("year_id", scope.yearId).eq("duration", g.duration).eq("is_active", true).limit(1);
  const plan = ((plans ?? []) as { id: string; faculty_id: string; year_id: string; duration: PlanDuration }[])[0];
  if (!plan) return { ok: false, error: "There is no plan of this length for your year yet." };

  const { data: taken } = await db.rpc("ambassador_take_seat", { p_grant: g.id, p_student: me.id });
  if (taken !== "ok") {
    const msg: Record<string, string> = {
      already: "You already used this link.",
      full: "All the subscriptions of this link were taken.",
      expired: "This link has expired.",
      closed: "This link is not valid any more.",
    };
    return { ok: false, error: msg[String(taken)] ?? "Could not use this link. Try again." };
  }
  const { data: sub, error } = await db
    .from("qcm_subscriptions")
    .insert({
      user_id: me.id,
      plan_id: plan.id,
      faculty_id: plan.faculty_id,
      year_id: plan.year_id,
      status: "active",
      amount: 0,
      starts_at: now.toISOString(),
      expires_at: new Date(now.getTime() + DURATION_DAYS[g.duration] * 86_400_000).toISOString(),
    })
    .select("id")
    .single();
  if (error || !sub) {
    await db.rpc("ambassador_return_seat", { p_grant: g.id, p_student: me.id });
    return { ok: false, error: "Could not start the subscription. Try again." };
  }
  const subId = (sub as { id: string }).id;
  await db.from("ambassador_grant_uses").update({ subscription_id: subId }).eq("grant_id", g.id).eq("student_id", me.id);
  const first = (me.full_name ?? "").trim().split(/\s+/)[0] || "A student";
  await db.from("user_notifications").insert({
    user_id: g.ambassador_id,
    kind: "ambassador_gift_used",
    title: `${first} used your prepaid link`,
    body: `${DURATION_LABEL[g.duration]} · ${g.used + 1}/${g.seats}`,
    href: "/dashboard/ambassador",
    data: { grant_id: g.id },
    dedupe_key: `ambgift:${g.id}:${me.id}`,
  });
  revalidatePath("/dashboard/qcm");
  return { ok: true };
}
