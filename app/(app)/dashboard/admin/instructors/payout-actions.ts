"use server";

import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/supabase/auth";
import { UUID_RE, adminDb, formatDZ, notify } from "@/lib/manual-payments";
import { payoutSummary, platformAccount } from "@/lib/payouts";
import { createAdminClient } from "@/lib/supabase/server";

export type PayoutResult = { ok: true } | { ok: false; error: string };

async function superAdmin() {
  const me = await getAppUser();
  return me && me.role === "super_admin" ? me : null;
}

async function isInstructor(id: string): Promise<boolean> {
  if (!UUID_RE.test(id)) return false;
  const { data } = await adminDb().from("users").select("role").eq("id", id).maybeSingle();
  return (data as { role: string } | null)?.role === "instructor";
}

function refresh(instructorId: string) {
  revalidatePath(`/dashboard/admin/instructors/${instructorId}`);
  revalidatePath("/dashboard/admin/instructors");
  revalidatePath("/dashboard/instructor/payouts");
}

const money = (v: unknown) => Math.round(Number(String(v ?? "").replace(/[\s,]/g, "")));

/** Bimaristan's commission for this instructor (applies to new sales only). */
export async function setInstructorPercent(instructorId: string, percent: number): Promise<PayoutResult> {
  const me = await superAdmin();
  if (!me) return { ok: false, error: "Only the super admin can change the commission." };
  if (!(await isInstructor(instructorId))) return { ok: false, error: "Instructor not found." };
  const p = Number(percent);
  if (!Number.isFinite(p) || p < 0 || p > 100) return { ok: false, error: "The commission must be between 0 and 100%." };
  const { error } = await adminDb()
    .from("instructor_terms")
    .upsert({ user_id: instructorId, platform_percent: Math.round(p * 10) / 10, updated_by: me.id, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) return { ok: false, error: "Could not save. Try again." };
  refresh(instructorId);
  return { ok: true };
}

/** "Demand payment": ask the instructor to send Bimaristan's share. He gets a notification. */
export async function demandPayment(instructorId: string, amountRaw: string, noteRaw: string): Promise<PayoutResult> {
  const me = await superAdmin();
  if (!me) return { ok: false, error: "Only the super admin can ask for a payment." };
  if (!(await isInstructor(instructorId))) return { ok: false, error: "Instructor not found." };
  const amount = money(amountRaw);
  if (!(amount > 0)) return { ok: false, error: "Type the amount to ask for." };
  const sum = await payoutSummary(instructorId);
  if (sum.open) return { ok: false, error: "There is already a request waiting for this instructor." };
  if (sum.net <= 0) return { ok: false, error: "This instructor doesn't owe Bimaristan anything right now." };
  if (amount > sum.net) return { ok: false, error: `He owes ${formatDZ(sum.net)} at most.` };
  const acc = await platformAccount(me.id);
  if (!acc) return { ok: false, error: "Add your own BaridiMob / CCP account first (Payments → My payment account), so he knows where to send it." };
  const note = String(noteRaw ?? "").replace(/\s+/g, " ").trim().slice(0, 300) || null;

  const { error } = await adminDb().from("instructor_settlements").insert({
    instructor_id: instructorId,
    direction: "to_platform",
    amount,
    status: "requested",
    note,
    requested_by: me.id,
    pay_to_holder: acc.holder,
    pay_to_account: acc.text,
  });
  if (error) return { ok: false, error: "Could not send the request. Try again." };
  await notify([instructorId], {
    kind: "payout_request",
    title: `Bimaristan asks you to send ${formatDZ(amount)}`,
    body: `Its commission on the BaridiMob / CCP sales you received. Send it to ${acc.holder}, then tap "I sent it".`,
    href: "/dashboard/instructor/payouts",
    key: `payreq:${instructorId}:${Date.now()}`,
  });
  refresh(instructorId);
  return { ok: true };
}

/** The money arrived (or a request is settled another way). */
export async function confirmSettlement(id: string): Promise<PayoutResult> {
  const me = await superAdmin();
  if (!me) return { ok: false, error: "Only the super admin can confirm." };
  if (!UUID_RE.test(id)) return { ok: false, error: "Not found." };
  const { data } = await adminDb()
    .from("instructor_settlements")
    .update({ status: "confirmed", confirmed_by: me.id, confirmed_at: new Date().toISOString() })
    .eq("id", id)
    .in("status", ["requested", "sent"])
    .select("instructor_id, amount");
  const row = ((data ?? []) as { instructor_id: string; amount: number | string }[])[0];
  if (!row) return { ok: false, error: "This request was already handled." };
  await notify([row.instructor_id], {
    kind: "payout_confirmed",
    title: `Bimaristan received your ${formatDZ(row.amount)}`,
    body: "Thank you. Your balance is up to date.",
    href: "/dashboard/instructor/payouts",
    key: `payok:${id}`,
  });
  refresh(row.instructor_id);
  return { ok: true };
}

export async function cancelSettlement(id: string): Promise<PayoutResult> {
  const me = await superAdmin();
  if (!me) return { ok: false, error: "Only the super admin can cancel." };
  if (!UUID_RE.test(id)) return { ok: false, error: "Not found." };
  const { data } = await adminDb()
    .from("instructor_settlements")
    .update({ status: "cancelled" })
    .eq("id", id)
    .in("status", ["requested", "sent"])
    .select("instructor_id");
  const row = ((data ?? []) as { instructor_id: string }[])[0];
  if (!row) return { ok: false, error: "This request was already handled." };
  refresh(row.instructor_id);
  return { ok: true };
}

/** Bimaristan paid the instructor his share (recorded by the super admin). */
export async function recordPaymentToInstructor(instructorId: string, amountRaw: string, referenceRaw: string): Promise<PayoutResult> {
  const me = await superAdmin();
  if (!me) return { ok: false, error: "Only the super admin can record a payment." };
  if (!(await isInstructor(instructorId))) return { ok: false, error: "Instructor not found." };
  const amount = money(amountRaw);
  if (!(amount > 0)) return { ok: false, error: "Type the amount you sent." };
  const sum = await payoutSummary(instructorId);
  if (sum.net >= 0) return { ok: false, error: "Bimaristan doesn't owe this instructor anything right now." };
  if (amount > -sum.net) return { ok: false, error: `Bimaristan owes him ${formatDZ(-sum.net)} at most.` };
  const reference = String(referenceRaw ?? "").replace(/\s+/g, " ").trim().slice(0, 120) || null;
  const now = new Date().toISOString();
  const { error } = await adminDb().from("instructor_settlements").insert({
    instructor_id: instructorId,
    direction: "to_instructor",
    amount,
    status: "confirmed",
    requested_by: me.id,
    sent_reference: reference,
    sent_at: now,
    confirmed_by: me.id,
    confirmed_at: now,
  });
  if (error) return { ok: false, error: "Could not save. Try again." };
  await notify([instructorId], {
    kind: "payout_paid",
    title: `Bimaristan sent you ${formatDZ(amount)}`,
    body: reference ? `Your share of the sales. Reference: ${reference}` : "Your share of the wallet and card sales.",
    href: "/dashboard/instructor/payouts",
    key: `paid:${instructorId}:${Date.now()}`,
  });
  refresh(instructorId);
  return { ok: true };
}

/** Fresh numbers for the Payouts panel (after an action, without reloading the page). */
export async function loadPayoutPanel(instructorId: string) {
  const me = await superAdmin();
  if (!me || !UUID_RE.test(instructorId)) return null;
  const pay = await payoutSummary(instructorId);
  const paths = pay.settlements.map((s) => s.proofPath).filter(Boolean) as string[];
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data } = await createAdminClient().storage.from("settlement-proofs").createSignedUrls(paths, 60 * 30);
    for (const x of data ?? []) if (x.path && x.signedUrl) signed.set(x.path, x.signedUrl);
  }
  return {
    summary: {
      percent: pay.percent,
      collectedByInstructor: pay.collectedByInstructor,
      collectedByPlatform: pay.collectedByPlatform,
      instructorOwes: pay.instructorOwes,
      platformOwes: pay.platformOwes,
      paidToPlatform: pay.paidToPlatform,
      paidToInstructor: pay.paidToInstructor,
      net: pay.net,
    },
    settlements: pay.settlements.map((s) => ({
      id: s.id,
      direction: s.direction,
      amount: s.amount,
      status: s.status,
      note: s.note,
      requestedAt: s.requestedAt,
      sentReference: s.sentReference,
      proofUrl: s.proofPath ? signed.get(s.proofPath) ?? null : null,
      sentAt: s.sentAt,
      confirmedAt: s.confirmedAt,
    })),
  };
}
