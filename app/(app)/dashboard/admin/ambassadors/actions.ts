"use server";

import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/supabase/auth";
import { UUID_RE, adminDb } from "@/lib/manual-payments";
import { CODE_RE, newToken, normalizeCode } from "@/lib/ambassadors";

type Result = { ok: true; id?: string } | { ok: false; error: string };

async function requireAdmin() {
  const me = await getAppUser();
  return me && ["admin", "super_admin"].includes(me.role) ? me : null;
}
const refresh = (id?: string) => {
  revalidatePath("/dashboard/admin/ambassadors");
  if (id) revalidatePath(`/dashboard/admin/ambassadors/${id}`);
};

/** Make a student an ambassador (by email), with his code. */
export async function addAmbassador(email: string, code: string): Promise<Result> {
  const me = await requireAdmin();
  if (!me) return { ok: false, error: "Only admins can do this." };
  const c = normalizeCode(code);
  if (!CODE_RE.test(c)) return { ok: false, error: "The code must be 3 to 20 letters or numbers (A-Z, 0-9, - or _)." };
  const db = adminDb();
  const { data: u } = await db.from("users").select("id, role, status").eq("email", email.trim().toLowerCase()).maybeSingle();
  const user = u as { id: string; role: string; status: string } | null;
  if (!user) return { ok: false, error: "No account with this email." };
  if (user.role !== "student") return { ok: false, error: "Only a student account can be an ambassador." };
  const { data: taken } = await db.from("ambassadors").select("user_id").eq("code", c).maybeSingle();
  if (taken) return { ok: false, error: "This code is already used by another ambassador." };
  const { error } = await db.from("ambassadors").insert({ user_id: user.id, code: c, created_by: me.id });
  if (error) return { ok: false, error: /duplicate|unique/i.test(error.message) ? "This student is already an ambassador." : "Could not save." };
  await db.from("user_notifications").insert({
    user_id: user.id,
    kind: "ambassador_welcome",
    title: "You are now a Bimaristan ambassador",
    body: `Your code: ${c}`,
    href: "/dashboard/ambassador",
    data: {},
    dedupe_key: `ambwelcome:${user.id}`,
  });
  refresh();
  return { ok: true, id: user.id };
}

export async function updateAmbassador(userId: string, v: { code: string; linkPct: number; codePct: number; active: boolean }): Promise<Result> {
  const me = await requireAdmin();
  if (!me) return { ok: false, error: "Only admins can do this." };
  if (!UUID_RE.test(userId)) return { ok: false, error: "Not found." };
  const c = normalizeCode(v.code);
  if (!CODE_RE.test(c)) return { ok: false, error: "The code must be 3 to 20 letters or numbers (A-Z, 0-9, - or _)." };
  const lp = Number(v.linkPct), cp = Number(v.codePct);
  if (![lp, cp].every((x) => Number.isFinite(x) && x >= 0 && x <= 50)) return { ok: false, error: "Percentages must be between 0 and 50." };
  const db = adminDb();
  const { data: taken } = await db.from("ambassadors").select("user_id").eq("code", c).maybeSingle();
  if (taken && (taken as { user_id: string }).user_id !== userId) return { ok: false, error: "This code is already used by another ambassador." };
  const { error } = await db.from("ambassadors").update({ code: c, link_pct: lp, code_pct: cp, active: !!v.active }).eq("user_id", userId);
  if (error) return { ok: false, error: "Could not save." };
  refresh(userId);
  return { ok: true };
}

/** A prepaid link: `seats` free subscriptions of `duration` for the first students who open it. */
export async function createGrant(userId: string, v: { duration: string; seats: number; expiresAt: string | null; note: string | null }): Promise<Result> {
  const me = await requireAdmin();
  if (!me) return { ok: false, error: "Only admins can do this." };
  if (!UUID_RE.test(userId)) return { ok: false, error: "Not found." };
  if (!["1month", "6months", "1year"].includes(v.duration)) return { ok: false, error: "Choose the length." };
  const seats = Math.floor(Number(v.seats));
  if (!(seats >= 1 && seats <= 1000)) return { ok: false, error: "Between 1 and 1000 subscriptions." };
  const exp = v.expiresAt && /^\d{4}-\d{2}-\d{2}$/.test(v.expiresAt) ? v.expiresAt : null;
  const { error } = await adminDb().from("ambassador_grants").insert({ ambassador_id: userId, token: newToken(), duration: v.duration, seats, expires_at: exp, note: v.note?.trim().slice(0, 300) || null, created_by: me.id });
  if (error) return { ok: false, error: "Could not create the link." };
  refresh(userId);
  return { ok: true };
}

export async function setGrantActive(grantId: string, userId: string, active: boolean): Promise<Result> {
  const me = await requireAdmin();
  if (!me) return { ok: false, error: "Only admins can do this." };
  if (!UUID_RE.test(grantId)) return { ok: false, error: "Not found." };
  await adminDb().from("ambassador_grants").update({ active }).eq("id", grantId);
  refresh(userId);
  return { ok: true };
}

/** You paid the ambassador what he is owed (outside the site): record it. */
export async function payAmbassador(userId: string, note: string | null): Promise<Result> {
  const me = await requireAdmin();
  if (!me) return { ok: false, error: "Only admins can do this." };
  if (!UUID_RE.test(userId)) return { ok: false, error: "Not found." };
  const db = adminDb();
  const { data } = await db.from("ambassador_referrals").select("id, commission").eq("ambassador_id", userId).is("payout_id", null);
  const rows = (data ?? []) as { id: string; commission: number }[];
  const amount = rows.reduce((s, r) => s + r.commission, 0);
  if (amount <= 0) return { ok: false, error: "Nothing to pay." };
  const { data: p, error } = await db.from("ambassador_payouts").insert({ ambassador_id: userId, amount, note: note?.trim().slice(0, 500) || null, created_by: me.id }).select("id").single();
  if (error || !p) return { ok: false, error: "Could not save." };
  const pid = (p as { id: string }).id;
  await db.from("ambassador_referrals").update({ payout_id: pid }).in("id", rows.map((r) => r.id));
  await db.from("user_notifications").insert({
    user_id: userId,
    kind: "ambassador_paid",
    title: "You received your ambassador earnings",
    body: `${amount.toLocaleString("fr-DZ")} DA`,
    href: "/dashboard/ambassador",
    data: { payout_id: pid },
    dedupe_key: `ambpay:${pid}`,
  });
  refresh(userId);
  return { ok: true };
}
