import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/server";
import { DURATION_DAYS, type PlanDuration } from "@/lib/subscription-types";
import { getInvoiceStatus } from "@/lib/slickpay";
import { confirmBookPackOrder } from "@/lib/book-packs";
import { confirmBookInvoice } from "@/lib/book-payments";
import { recordEnrollmentPaid, recordPackPaid, recordSubscriptionPaid } from "@/lib/payment-events";

/**
 * POST /api/slickpay/webhook
 *
 * SlickPay POSTs here when a payment status changes (same payload as
 * GET /users/invoices/{id}). We verify the signature, check completed === 1,
 * then activate the right record based on the reference we sent:
 *   sub:{id}  → qcm_subscriptions
 *   enr:{id}  → enrollments
 *   book:{id} → book_purchases (an ebook)
 *   pack:{id} → the pending enrollments of THAT student for the pack's courses
 *
 * Nothing is activated on the webhook's word alone: we always ask SlickPay
 * whether the invoice stored on our own record is paid (the same check the
 * return pages do), so a forged call cannot unlock anything.
 */
export async function POST(request: Request) {
  const secret = process.env.SLICKPAY_WEBHOOK_SECRET ?? "";

  // 1. Verify signature (SlickPay sends it in the header).
  const sig = request.headers.get("x-slickpay-signature") ??
    request.headers.get("webhook-signature") ?? "";
  if (secret && sig !== secret) {
    console.warn("[webhook] signature mismatch", { sig });
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  // 2. Parse the payload.
  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid json" }, { status: 400 });
  }

  // 3. Only act on completed payments (completed === 1).
  const completed =
    Number(
      (payload.completed ??
        (payload.data as { completed?: number } | undefined)?.completed) ?? 0
    );
  if (completed !== 1) {
    // Not paid yet (cancelled, pending) — acknowledge but do nothing.
    return NextResponse.json({ ok: true, action: "ignored" });
  }

  // 4. Extract our reference from webhook_meta_data.
  const meta = (payload.meta_data ?? payload.webhook_meta_data ?? {}) as Record<string, string>;
  const reference: string = meta.reference ?? "";

  if (!reference) {
    console.warn("[webhook] completed but no reference in meta_data", payload);
    return NextResponse.json({ ok: true, action: "no_reference" });
  }

  const admin = createAdminClient();
  const [type, id] = reference.split(":") as [string, string];

  // ── sub:{subId} → activate a subscription ──────────────────────────────
  if (type === "sub") {
    const db = admin as unknown as {
      from: (t: string) => {
        select: (c: string) => { eq: (k: string, v: string) => { maybeSingle: <T>() => Promise<{ data: T | null }> } };
        update: (v: Record<string, unknown>) => { eq: (k: string, v: string) => Promise<{ error: { message: string } | null }> };
      };
    };

    const { data: sub } = await db
      .from("qcm_subscriptions")
      .select("id, status, plan_id, slickpay_invoice_id")
      .eq("id", id)
      .maybeSingle<{ id: string; status: string; plan_id: string | null; slickpay_invoice_id: string | null }>();

    if (!sub) return NextResponse.json({ ok: false, error: "sub not found" }, { status: 404 });
    if (sub.status === "active") return NextResponse.json({ ok: true, action: "already_active" });
    if (!sub.slickpay_invoice_id || (await getInvoiceStatus(sub.slickpay_invoice_id)) !== "paid") {
      return NextResponse.json({ ok: true, action: "not_paid" });
    }

    const { data: plan } = await db
      .from("qcm_plans")
      .select("duration")
      .eq("id", sub.plan_id ?? "")
      .maybeSingle<{ duration: PlanDuration }>();

    const duration = (plan?.duration ?? "1month") as PlanDuration;
    const now = new Date();
    const expires = new Date(now.getTime() + DURATION_DAYS[duration] * 24 * 60 * 60 * 1000);

    await db.from("qcm_subscriptions").update({
      status: "active",
      starts_at: now.toISOString(),
      expires_at: expires.toISOString(),
    }).eq("id", sub.id);

    await recordSubscriptionPaid(sub.id);
    console.log("[webhook] subscription activated", sub.id);
    return NextResponse.json({ ok: true, action: "subscription_activated" });
  }

  // ── enr:{enrollmentId} → activate a course enrollment ──────────────────
  if (type === "enr") {
    const db = admin as unknown as {
      from: (t: string) => {
        select: (c: string) => { eq: (k: string, v: string) => { maybeSingle: <T>() => Promise<{ data: T | null }> } };
        update: (v: Record<string, unknown>) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => Promise<{ error: { message: string } | null }> } };
      };
    };
    const { data: enr } = await db
      .from("enrollments")
      .select("id, status, slickpay_invoice_id")
      .eq("id", id)
      .maybeSingle<{ id: string; status: string; slickpay_invoice_id: string | null }>();
    if (!enr) return NextResponse.json({ ok: false, error: "enrollment not found" }, { status: 404 });
    if (enr.status === "active") return NextResponse.json({ ok: true, action: "already_active" });
    if (!enr.slickpay_invoice_id || (await getInvoiceStatus(enr.slickpay_invoice_id)) !== "paid") {
      return NextResponse.json({ ok: true, action: "not_paid" });
    }
    await db.from("enrollments").update({ status: "active" }).eq("id", id).eq("status", "revoked");
    await recordEnrollmentPaid(id);
    console.log("[webhook] enrollment activated", id);
    return NextResponse.json({ ok: true, action: "enrollment_activated" });
  }

  // ── book:{purchaseId} → open the ebook (only if SlickPay says the invoice is paid) ──
  if (type === "book") {
    const r = await confirmBookInvoice(id, null);
    console.log("[webhook] book", id, r.ok ? "activated" : r.error);
    return NextResponse.json({ ok: true, action: r.ok ? "book_activated" : "not_paid" });
  }

  // ── bpack:{orderId} → open every book of an ebook pack (only if the invoice is paid) ──
  if (type === "bpack") {
    const r = await confirmBookPackOrder(id, null);
    console.log("[webhook] ebook pack", id, r.ok ? "activated" : r.error);
    return NextResponse.json({ ok: true, action: r.ok ? "book_pack_activated" : "not_paid" });
  }

  // ── pack:{packId} → activate all courses in the pack ───────────────────
  if (type === "pack") {
    const db = admin as unknown as {
      from: (t: string) => {
        select: (c: string) => {
          eq: (k: string, v: string) => {
            in: (k: string, v: string[]) => { eq: (k: string, v: string) => Promise<{ data: unknown }> };
          } & Promise<{ data: unknown }>;
        };
        update: (v: Record<string, unknown>) => {
          in: (k: string, v: string[]) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => Promise<{ error: { message: string } | null }> } } };
        };
      };
    };

    // The invoice this webhook is about. Only enrollments tagged with it are touched,
    // so one student's payment never unlocks the pack for anybody else.
    const invoiceId = String(payload.id ?? (payload.data as { id?: unknown } | undefined)?.id ?? "");
    if (!invoiceId) return NextResponse.json({ ok: true, action: "no_invoice" });
    if ((await getInvoiceStatus(invoiceId)) !== "paid") return NextResponse.json({ ok: true, action: "not_paid" });

    const { data: items } = (await db.from("course_pack_items").select("course_id").eq("pack_id", id)) as { data: { course_id: string }[] | null };
    const courseIds = (items ?? []).map((i) => i.course_id);
    if (courseIds.length === 0) return NextResponse.json({ ok: true, action: "empty_pack" });

    const { data: rows } = (await db
      .from("enrollments")
      .select("student_id")
      .eq("slickpay_invoice_id", invoiceId)
      .in("course_id", courseIds)
      .eq("status", "revoked")) as { data: { student_id: string }[] | null };
    const students = [...new Set((rows ?? []).map((r) => r.student_id))];
    if (students.length !== 1) return NextResponse.json({ ok: true, action: "nothing_pending" });

    await db
      .from("enrollments")
      .update({ status: "active" })
      .in("course_id", courseIds)
      .eq("student_id", students[0])
      .eq("slickpay_invoice_id", invoiceId)
      .eq("status", "revoked");
    await recordPackPaid(id, students[0], "slickpay", `pack:${invoiceId}`);

    console.log("[webhook] pack enrollments activated", id);
    return NextResponse.json({ ok: true, action: "pack_activated" });
  }

  return NextResponse.json({ ok: true, action: "unknown_type" });
}
