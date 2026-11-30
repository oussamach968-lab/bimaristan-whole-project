"use server";

import { recordPaymentEvent, recordSubscriptionPaid, subscriptionTitle } from "@/lib/payment-events";
import { checkPromo, holdPromo, type PromoCheck } from "@/lib/promo-codes";

type OkPromo = Extract<PromoCheck, { ok: true }>;

/** A 100% promo code: the subscription starts now, nothing to pay. */
async function grantPlanWithPromo(
  userId: string,
  plan: { id: string; faculty_id: string; year_id: string; duration: PlanDuration },
  promo: OkPromo
): Promise<{ ok: true } | { ok: false; error: string }> {
  const now = new Date();
  const { data, error } = await (createAdminClient() as unknown as {
    from: (t: string) => { insert: (v: Record<string, unknown>) => { select: (c: string) => { single: <T>() => Promise<{ data: T | null; error: { message: string } | null }> } } };
  })
    .from("qcm_subscriptions")
    .insert({
      user_id: userId,
      plan_id: plan.id,
      faculty_id: plan.faculty_id,
      year_id: plan.year_id,
      status: "active",
      amount: 0,
      starts_at: now.toISOString(),
      expires_at: new Date(now.getTime() + DURATION_DAYS[plan.duration] * 86_400_000).toISOString(),
    })
    .select("id")
    .single<{ id: string }>();
  if (error || !data) return { ok: false, error: error?.message ?? "Could not start the subscription." };
  await holdPromo(`sub:${data.id}`, promo, { studentId: userId, kind: "subscription", refId: plan.id, title: await subscriptionTitle(plan.year_id), method: "promo", used: true });
  revalidatePath("/dashboard/qcm");
  return { ok: true };
}
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/supabase/auth";
import { createInvoice, getInvoiceStatus } from "@/lib/slickpay";
import { DURATION_DAYS, type PlanDuration } from "@/lib/subscription-types";
import { planPurchaseError } from "@/lib/subscription-scope";

export type StartResult = { ok: true; paymentUrl: string } | { ok: false; error: string };

async function siteUrl(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const proto = host.startsWith("localhost") ? "http" : "https";
  return `${proto}://${host}`;
}

/**
 * Begin a subscription purchase:
 *  1. validate the plan
 *  2. create a SlickPay invoice (amount in DZD)
 *  3. record a PENDING subscription with the invoice id
 *  4. return the SATIM payment URL for redirect
 *
 * All writes use the service-role client (RLS forbids client writes), so a
 * student can never create an active subscription themselves.
 */
export async function startSubscription(planId: string, promoCode?: string | null): Promise<StartResult> {
  const user = await requireUser();
  const admin = createAdminClient();

  // 1. Load the plan (server-side, trusted).
  const { data: planRow, error: planErr } = await (admin as unknown as {
    from: (t: string) => {
      select: (c: string) => {
        eq: (k: string, v: string) => {
          maybeSingle: <T>() => Promise<{ data: T | null; error: { message: string } | null }>;
        };
      };
    };
  })
    .from("qcm_plans")
    .select("id, faculty_id, year_id, duration, price, is_active")
    .eq("id", planId)
    .maybeSingle<{
      id: string;
      faculty_id: string;
      year_id: string;
      duration: PlanDuration;
      price: number | string;
      is_active: boolean;
    }>();

  if (planErr || !planRow || !planRow.is_active) {
    return { ok: false, error: "That plan is not available." };
  }

  // Students may only buy plans for their own faculty + year.
  const scopeErr = await planPurchaseError(user, planRow);
  if (scopeErr) return { ok: false, error: scopeErr };

  const fullPrice = Number(planRow.price);
  let promo: OkPromo | null = null;
  if (promoCode && fullPrice > 0) {
    const c = await checkPromo({ code: promoCode, studentId: user.id, kind: "subscription", refId: planRow.id, amount: fullPrice });
    if (!c.ok) return { ok: false, error: c.error };
    promo = c;
  }
  const amount = promo ? promo.final : fullPrice;
  if (promo && amount <= 0) {
    const g = await grantPlanWithPromo(user.id, planRow, promo);
    return g.ok ? { ok: true, paymentUrl: "/dashboard/qcm" } : g;
  }

  // 3a. Create the pending subscription first so we have an id for the return url.
  const insertDb = admin as unknown as {
    from: (t: string) => {
      insert: (v: Record<string, unknown>) => {
        select: (c: string) => {
          single: <T>() => Promise<{ data: T | null; error: { message: string } | null }>;
        };
      };
      update: (v: Record<string, unknown>) => { eq: (k: string, val: string) => Promise<{ error: { message: string } | null }> };
    };
  };

  const { data: sub, error: subErr } = await insertDb
    .from("qcm_subscriptions")
    .insert({
      user_id: user.id,
      plan_id: planRow.id,
      faculty_id: planRow.faculty_id,
      year_id: planRow.year_id,
      status: "pending",
      amount,
    })
    .select("id")
    .single<{ id: string }>();

  if (subErr || !sub) return { ok: false, error: "Could not start subscription." };

  // 2. Create SlickPay invoice; return URL points back to our verify page.
  const base = await siteUrl();
  const returnUrl = `${base}/dashboard/subscribe/complete?sub=${sub.id}`;
  const invoice = await createInvoice({
    amount,
    returnUrl,
    itemName: "Bimaristan QCM Subscription",
    customerName: user.full_name ?? undefined,
    customerEmail: user.email ?? undefined,
    reference: `sub:${sub.id}`,
  });

  if (!invoice.ok) return { ok: false, error: invoice.error };

  await holdPromo(`sub:${sub.id}`, promo, { studentId: user.id, kind: "subscription", refId: planRow.id, title: await subscriptionTitle(planRow.year_id), method: "slickpay", used: false });

  // 3b. Save the invoice id on the pending subscription.
  await insertDb
    .from("qcm_subscriptions")
    .update({ slickpay_invoice_id: invoice.invoiceId })
    .eq("id", sub.id);

  return { ok: true, paymentUrl: invoice.paymentUrl };
}

export type VerifyResult =
  | { ok: true; status: "active" }
  | { ok: false; status: "unpaid" | "error"; error: string };

/**
 * Verify a returned subscription: ask SlickPay if the invoice is paid, and
 * ONLY THEN activate. Idempotent — re-verifying an already-active sub is fine.
 */
export async function verifySubscription(subId: string): Promise<VerifyResult> {
  const user = await requireUser();
  const admin = createAdminClient();

  const db = admin as unknown as {
    from: (t: string) => {
      select: (c: string) => {
        eq: (k: string, v: string) => {
          maybeSingle: <T>() => Promise<{ data: T | null; error: { message: string } | null }>;
        };
      };
      update: (v: Record<string, unknown>) => { eq: (k: string, val: string) => Promise<{ error: { message: string } | null }> };
    };
  };

  const { data: sub } = await db
    .from("qcm_subscriptions")
    .select("id, user_id, status, slickpay_invoice_id, plan_id")
    .eq("id", subId)
    .maybeSingle<{
      id: string;
      user_id: string;
      status: string;
      slickpay_invoice_id: string | null;
      plan_id: string | null;
    }>();

  if (!sub || sub.user_id !== user.id) {
    return { ok: false, status: "error", error: "Subscription not found." };
  }
  if (sub.status === "active") return { ok: true, status: "active" };
  if (!sub.slickpay_invoice_id) {
    return { ok: false, status: "error", error: "No invoice to verify." };
  }

  // The security-critical check: ask SlickPay directly.
  const status = await getInvoiceStatus(sub.slickpay_invoice_id);
  if (status !== "paid") {
    return { ok: false, status: "unpaid", error: "Payment not completed yet." };
  }

  // Need the plan duration to compute expiry.
  const { data: planRow } = await db
    .from("qcm_plans")
    .select("id, duration")
    .eq("id", sub.plan_id ?? "")
    .maybeSingle<{ id: string; duration: PlanDuration }>();

  const duration = (planRow?.duration ?? "1month") as PlanDuration;
  const now = new Date();
  const expires = new Date(now.getTime() + DURATION_DAYS[duration] * 24 * 60 * 60 * 1000);

  const { error: upErr } = await db
    .from("qcm_subscriptions")
    .update({
      status: "active",
      starts_at: now.toISOString(),
      expires_at: expires.toISOString(),
    })
    .eq("id", sub.id);

  if (upErr) return { ok: false, status: "error", error: "Could not activate." };
  await recordSubscriptionPaid(sub.id);
  return { ok: true, status: "active" };
}

/** Pay for a QCM subscription using wallet balance (atomic debit, then activate). */
export async function paySubscriptionWithWallet(planId: string, promoCode?: string | null): Promise<VerifyResult> {
  const user = await requireUser();
  const supabase = await createClient();
  const admin = createAdminClient();

  const { data: planRow } = await (admin as unknown as {
    from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { maybeSingle: <T>() => Promise<{ data: T | null }> } } };
  })
    .from("qcm_plans")
    .select("id, faculty_id, year_id, duration, price, is_active")
    .eq("id", planId)
    .maybeSingle<{ id: string; faculty_id: string; year_id: string; duration: PlanDuration; price: number | string; is_active: boolean }>();

  if (!planRow || !planRow.is_active)
    return { ok: false, status: "error", error: "That plan is not available." };

  // Students may only buy plans for their own faculty + year (checked BEFORE any debit).
  const scopeErr = await planPurchaseError(user, planRow);
  if (scopeErr) return { ok: false, status: "error", error: scopeErr };

  const fullPrice = Number(planRow.price);
  if (fullPrice <= 0) return { ok: false, status: "error", error: "This plan is free." };
  let promo: OkPromo | null = null;
  if (promoCode) {
    const c = await checkPromo({ code: promoCode, studentId: user.id, kind: "subscription", refId: planRow.id, amount: fullPrice });
    if (!c.ok) return { ok: false, status: "error", error: c.error };
    promo = c;
  }
  const amount = promo ? promo.final : fullPrice;
  if (promo && amount <= 0) {
    const g = await grantPlanWithPromo(user.id, planRow, promo);
    return g.ok ? { ok: true, status: "active" } : { ok: false, status: "error", error: g.error };
  }

  // Atomic wallet debit.
  const { data, error } = await (supabase as unknown as {
    rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
  }).rpc("wallet_debit", {
    p_amount: amount,
    p_type: "subscription_payment",
    p_ref_type: "qcm_plan",
    p_ref_id: planId,
    p_desc: "QCM Subscription",
  });
  if (error) return { ok: false, status: "error", error: error.message };
  const res = data as { ok: boolean; error?: string; txn_id?: string };
  if (!res?.ok) return { ok: false, status: "error", error: res?.error ?? "Payment failed." };

  // Debit ok → create the active subscription.
  const now = new Date();
  const expires = new Date(now.getTime() + DURATION_DAYS[planRow.duration] * 24 * 60 * 60 * 1000);
  const { error: subErr } = await (admin as unknown as {
    from: (t: string) => { insert: (v: Record<string, unknown>) => Promise<{ error: { message: string } | null }> };
  })
    .from("qcm_subscriptions")
    .insert({
      user_id: user.id,
      plan_id: planRow.id,
      faculty_id: planRow.faculty_id,
      year_id: planRow.year_id,
      status: "active",
      amount,
      starts_at: now.toISOString(),
      expires_at: expires.toISOString(),
    });
  if (subErr) return { ok: false, status: "error", error: subErr.message };

  const walletKey = `wallet:${res.txn_id ?? `${user.id}:${planRow.id}:${Date.now()}`}`;
  if (promo) await holdPromo(walletKey, promo, { studentId: user.id, kind: "subscription", refId: planRow.id, title: await subscriptionTitle(planRow.year_id), method: "wallet", used: true });
  await recordPaymentEvent({
    kind: "subscription",
    method: "wallet",
    studentId: user.id,
    amount,
    title: await subscriptionTitle(planRow.year_id),
    qcmPlanId: planRow.id,
    facultyId: planRow.faculty_id,
    payeeId: null,
    key: walletKey,
  });
  revalidatePath("/dashboard/qcm");
  revalidatePath("/wallet");
  return { ok: true, status: "active" };
}

/**
 * Admin: force-activate a pending subscription after manual payment confirmation.
 * Used when SlickPay confirmed the payment but the verify page was never hit
 * (e.g. user closed the tab, wrong return URL after domain change).
 */
export async function adminActivateSubscription(
  subId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const me = await requireUser();
  if (me.role !== "super_admin" && me.role !== "admin")
    return { ok: false, error: "Not authorized." };

  const admin = createAdminClient();
  const db = admin as unknown as {
    from: (t: string) => {
      select: (c: string) => {
        eq: (k: string, v: string) => {
          maybeSingle: <T>() => Promise<{ data: T | null }>;
        };
      };
      update: (v: Record<string, unknown>) => {
        eq: (k: string, v: string) => Promise<{ error: { message: string } | null }>;
      };
    };
  };

  const { data: sub } = await db
    .from("qcm_subscriptions")
    .select("id, plan_id, status")
    .eq("id", subId)
    .maybeSingle<{ id: string; plan_id: string | null; status: string }>();

  if (!sub) return { ok: false, error: "Subscription not found." };
  if (sub.status === "active") return { ok: true }; // already active

  const { data: planRow } = await db
    .from("qcm_plans")
    .select("id, duration")
    .eq("id", sub.plan_id ?? "")
    .maybeSingle<{ id: string; duration: PlanDuration }>();

  const duration = (planRow?.duration ?? "1month") as PlanDuration;
  const now = new Date();
  const expires = new Date(
    now.getTime() + DURATION_DAYS[duration] * 24 * 60 * 60 * 1000
  );

  const { error } = await db
    .from("qcm_subscriptions")
    .update({
      status: "active",
      starts_at: now.toISOString(),
      expires_at: expires.toISOString(),
    })
    .eq("id", sub.id);

  if (error) return { ok: false, error: error.message };
  await recordSubscriptionPaid(sub.id, me.id);
  revalidatePath("/dashboard/subscriptions");
  return { ok: true };
}
