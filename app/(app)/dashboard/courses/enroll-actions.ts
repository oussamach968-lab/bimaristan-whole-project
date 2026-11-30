"use server";

import { recordEnrollmentPaid, recordPaymentEvent } from "@/lib/payment-events";
import { COURSE_PLAN_LABEL } from "@/lib/manual-payments";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/supabase/auth";
import { createInvoice, getInvoiceStatus } from "@/lib/slickpay";
import { effectivePrice } from "@/lib/pricing";
import { courseWaysError } from "@/lib/manual-payments";
import { checkPromo, holdPromo, type PromoCheck } from "@/lib/promo-codes";

type OkPromo = Extract<PromoCheck, { ok: true }>;

/** Activate (or create) the student's enrollment without a payment (100% promo code). */
async function grantWithPromo(
  admin: ReturnType<typeof createAdminClient>,
  studentId: string,
  courseId: string,
  pendingId: string | null,
  promo: OkPromo,
  title: string
): Promise<EnrollResult> {
  const db = admin as unknown as {
    from: (t: string) => {
      update: (v: Record<string, unknown>) => { eq: (k: string, v: string) => Promise<{ error: { message: string } | null }> };
      insert: (v: Record<string, unknown>) => { select: (c: string) => { single: <T>() => Promise<{ data: T | null; error: { message: string } | null }> } };
    };
  };
  let id = pendingId;
  if (id) {
    const { error } = await db.from("enrollments").update({ status: "active", source: "purchase" }).eq("id", id);
    if (error) return { ok: false, error: error.message };
  } else {
    const { data, error } = await db
      .from("enrollments")
      .insert({ course_id: courseId, student_id: studentId, source: "purchase", status: "active" })
      .select("id")
      .single<{ id: string }>();
    if (error || !data) return { ok: false, error: error?.message ?? "Could not enroll." };
    id = data.id;
  }
  await holdPromo(`enr:${id}`, promo, { studentId, kind: "course", refId: courseId, title, method: "promo", used: true });
  revalidatePath("/dashboard/courses");
  return { ok: true, enrolled: true };
}

export type EnrollResult =
  | { ok: true; enrolled: true }
  | { ok: true; paymentUrl: string }
  | { ok: false; error: string };

async function siteUrl(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const proto = host.startsWith("localhost") ? "http" : "https";
  return `${proto}://${host}`;
}

/** Enroll in a course. Free courses → enroll immediately. Paid → SlickPay. */
export type CourseSubType = "exam" | "yearly" | "lifetime";

export async function enrollInCourse(courseId: string, subscriptionType: CourseSubType = "yearly", promoCode?: string | null): Promise<EnrollResult> {
  const user = await requireUser();
  const admin = createAdminClient();

  function expiresAt(type: CourseSubType, examDays: number): string | null {
    if (type === "lifetime") return null;
    const days = type === "yearly" ? 365 : examDays;
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  }


  // Load the course (trusted, server-side).
  const { data: courseRow } = await (admin as unknown as {
    from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { maybeSingle: <T>() => Promise<{ data: T | null }> } } };
  })
    .from("courses")
    .select("id, title, price, price_exam, price_yearly, price_lifetime, exam_duration_days, status, discount_percent, discount_until")
    .eq("id", courseId)
    .maybeSingle<{ id: string; title: string; price: number | string | null; price_exam: number | null; price_yearly: number | null; price_lifetime: number | null; exam_duration_days: number | null; status: string; discount_percent: number | null; discount_until: string | null }>();

  if (!courseRow || courseRow.status !== "published") {
    return { ok: false, error: "This course isn't available." };
  }

  // Already actively enrolled? (revoked = stale pending payment, reused below)
  const { data: existing } = await (admin as unknown as {
    from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { limit: (n: number) => Promise<{ data: unknown[] | null }> } } } } };
  })
    .from("enrollments")
    .select("id")
    .eq("student_id", user.id)
    .eq("course_id", courseId)
    .eq("status", "active")
    .limit(1);
  if ((existing?.length ?? 0) > 0) return { ok: true, enrolled: true };

  // A previous failed payment may have left a pending (revoked) row — reuse it.
  const { data: pendingRows } = await (admin as unknown as {
    from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { limit: (n: number) => Promise<{ data: unknown[] | null }> } } } } };
  })
    .from("enrollments")
    .select("id")
    .eq("student_id", user.id)
    .eq("course_id", courseId)
    .eq("status", "revoked")
    .limit(1);
  const pendingId = ((pendingRows ?? []) as { id: string }[])[0]?.id ?? null;

  const _planPriceMap: Record<string, number | null> = {
    exam: courseRow.price_exam,
    yearly: courseRow.price_yearly,
    lifetime: courseRow.price_lifetime,
  };
  const _rawPlanPrice = _planPriceMap[subscriptionType];
  const price = (_rawPlanPrice !== null && _rawPlanPrice !== undefined)
    ? Number(_rawPlanPrice)
    : effectivePrice(courseRow.price, courseRow.discount_percent, courseRow.discount_until).finalDZD;

  // A promo code (checked again here, whatever the page showed).
  let promo: OkPromo | null = null;
  if (promoCode && price > 0) {
    const c = await checkPromo({ code: promoCode, studentId: user.id, kind: "course", refId: courseId, amount: price, key: pendingId ? `enr:${pendingId}` : null });
    if (!c.ok) return { ok: false, error: c.error };
    promo = c;
  }
  const toPay = promo ? promo.final : price;
  if (promo && toPay <= 0) {
    return grantWithPromo(admin, user.id, courseId, pendingId, promo, courseRow.title);
  }

  // FREE course → enroll immediately (reactivate a stale pending row if any).
  if (price <= 0) {
    if (pendingId) {
      const { error } = await (admin as unknown as {
        from: (t: string) => { update: (v: Record<string, unknown>) => { eq: (k: string, v: string) => Promise<{ error: { message: string } | null }> } };
      })
        .from("enrollments")
        .update({ status: "active", source: "purchase" })
        .eq("id", pendingId);
      if (error) return { ok: false, error: error.message };
      revalidatePath("/dashboard/courses");
      return { ok: true, enrolled: true };
    }
    const { error } = await (admin as unknown as {
      from: (t: string) => { insert: (v: Record<string, unknown>) => Promise<{ error: { message: string } | null }> };
    })
      .from("enrollments")
      .insert({
        course_id: courseId,
        student_id: user.id,
        source: "admin_grant",
        status: "active",
      });
    if (error) return { ok: false, error: error.message };
    revalidatePath("/dashboard/courses");
    return { ok: true, enrolled: true };
  }

  // The instructor may not allow card payment for this course.
  const slickErr = await courseWaysError([courseId], "slickpay");
  if (slickErr) return { ok: false, error: slickErr };

  // PAID course → pending enrollment (reuse a stale one) + SlickPay invoice.
  let enrId = pendingId;
  if (!enrId) {
    const { data: enr, error: enrErr } = await (admin as unknown as {
      from: (t: string) => { insert: (v: Record<string, unknown>) => { select: (c: string) => { single: <T>() => Promise<{ data: T | null; error: { message: string } | null }> } } };
    })
      .from("enrollments")
      .insert({
        course_id: courseId,
        student_id: user.id,
        source: "purchase",
        status: "revoked", // pending until paid; becomes 'active' on verify
      })
      .select("id")
      .single<{ id: string }>();
    if (enrErr || !enr) return { ok: false, error: "Could not start enrollment." };
    enrId = enr.id;
  }

  const base = await siteUrl();
  const returnUrl = `${base}/dashboard/courses/purchase-complete?enr=${enrId}`;
  const invoice = await createInvoice({
    amount: toPay,
    returnUrl,
    itemName: `Course: ${courseRow.title}`,
    customerName: user.full_name ?? undefined,
    customerEmail: user.email ?? undefined,
    reference: `enr:${enrId}`,
  });
  if (!invoice.ok) return { ok: false, error: invoice.error };

  // store invoice id on the enrollment (purchase_id holds the slickpay ref)
  await (admin as unknown as {
    from: (t: string) => { update: (v: Record<string, unknown>) => { eq: (k: string, v: string) => Promise<{ error: unknown }> } };
  })
    .from("enrollments")
    .update({ slickpay_invoice_id: invoice.invoiceId })
    .eq("id", enrId);
  // Remember the price, so the confirmed payment can be recorded with its amount.
  await (admin as unknown as {
    from: (t: string) => { update: (v: Record<string, unknown>) => { eq: (k: string, v: string) => Promise<{ error: unknown }> } };
  })
    .from("enrollments")
    .update({ paid_amount: toPay })
    .eq("id", enrId);
  await holdPromo(`enr:${enrId}`, promo, { studentId: user.id, kind: "course", refId: courseId, title: courseRow.title, method: "slickpay", used: false });

  return { ok: true, paymentUrl: invoice.paymentUrl };
}

/** Verify a paid enrollment on return from SlickPay. Activates only if paid. */
export async function verifyEnrollment(enrollmentId: string): Promise<EnrollResult> {
  const user = await requireUser();
  const admin = createAdminClient();

  function expiresAt(type: CourseSubType, examDays: number): string | null {
    if (type === "lifetime") return null;
    const days = type === "yearly" ? 365 : examDays;
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  }


  const { data: enr } = await (admin as unknown as {
    from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { maybeSingle: <T>() => Promise<{ data: T | null }> } } };
  })
    .from("enrollments")
    .select("id, student_id, course_id, status, slickpay_invoice_id")
    .eq("id", enrollmentId)
    .maybeSingle<{ id: string; student_id: string; course_id: string; status: string; slickpay_invoice_id: string | null }>();

  if (!enr || enr.student_id !== user.id) return { ok: false, error: "Enrollment not found." };
  if (enr.status === "active") return { ok: true, enrolled: true };
  if (!enr.slickpay_invoice_id) return { ok: false, error: "No invoice to verify." };

  const status = await getInvoiceStatus(enr.slickpay_invoice_id);
  if (status !== "paid") return { ok: false, error: "Payment not completed yet." };

  const { error } = await (admin as unknown as {
    from: (t: string) => { update: (v: Record<string, unknown>) => { eq: (k: string, v: string) => Promise<{ error: { message: string } | null }> } };
  })
    .from("enrollments")
    .update({ status: "active" })
    .eq("id", enr.id);

  if (error) return { ok: false, error: "Could not activate enrollment." };
  await recordEnrollmentPaid(enr.id);
  revalidatePath("/dashboard/courses");
  return { ok: true, enrolled: true };
}

/** Pay for a course using wallet balance (atomic debit, then enroll). */
export async function payCourseWithWallet(courseId: string, subscriptionType: CourseSubType = "yearly", promoCode?: string | null): Promise<EnrollResult> {
  const user = await requireUser();
  const supabase = await createClient();
  const admin = createAdminClient();

  const { data: courseRow } = await (admin as unknown as {
    from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { maybeSingle: <T>() => Promise<{ data: T | null }> } } };
  })
    .from("courses")
    .select("id, title, price, price_exam, price_yearly, price_lifetime, exam_duration_days, status, discount_percent, discount_until")
    .eq("id", courseId)
    .maybeSingle<{ id: string; title: string; price: number | string | null; price_exam: number | null; price_yearly: number | null; price_lifetime: number | null; exam_duration_days: number | null; status: string; discount_percent: number | null; discount_until: string | null }>();

  if (!courseRow || courseRow.status !== "published")
    return { ok: false, error: "This course isn't available." };

  // Already actively enrolled?
  const { data: existing } = await (admin as unknown as {
    from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { limit: (n: number) => Promise<{ data: unknown[] | null }> } } } } };
  })
    .from("enrollments").select("id")
    .eq("student_id", user.id).eq("course_id", courseId).eq("status", "active").limit(1);
  if ((existing?.length ?? 0) > 0) return { ok: true, enrolled: true };

  // Reuse a stale pending (revoked) row from an earlier failed payment.
  const { data: pendingRows } = await (admin as unknown as {
    from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { limit: (n: number) => Promise<{ data: unknown[] | null }> } } } } };
  })
    .from("enrollments").select("id")
    .eq("student_id", user.id).eq("course_id", courseId).eq("status", "revoked").limit(1);
  const pendingId = ((pendingRows ?? []) as { id: string }[])[0]?.id ?? null;

  const _planPriceMapW: Record<string, number | null> = {
    exam: courseRow.price_exam,
    yearly: courseRow.price_yearly,
    lifetime: courseRow.price_lifetime,
  };
  const _rawPlanPriceW = _planPriceMapW[subscriptionType];
  const price = (_rawPlanPriceW !== null && _rawPlanPriceW !== undefined)
    ? Number(_rawPlanPriceW)
    : effectivePrice(courseRow.price, courseRow.discount_percent, courseRow.discount_until).finalDZD;
  if (price <= 0) return { ok: false, error: "This course is free — just enroll." };
  const walletErr = await courseWaysError([courseId], "wallet");
  if (walletErr) return { ok: false, error: walletErr };
  let promo: OkPromo | null = null;
  if (promoCode) {
    const c = await checkPromo({ code: promoCode, studentId: user.id, kind: "course", refId: courseId, amount: price });
    if (!c.ok) return { ok: false, error: c.error };
    promo = c;
  }
  const toPay = promo ? promo.final : price;
  if (promo && toPay <= 0) return grantWithPromo(admin, user.id, courseId, pendingId, promo, courseRow.title);

  // Atomic wallet debit (checks balance, writes ledger).
  const { data, error } = await (supabase as unknown as {
    rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
  }).rpc("wallet_debit", {
    p_amount: toPay,
    p_type: "course_purchase",
    p_ref_type: "course",
    p_ref_id: courseId,
    p_desc: `Course: ${courseRow.title}`,
  });
  if (error) return { ok: false, error: error.message };
  const res = data as { ok: boolean; error?: string; txn_id?: string };
  if (!res?.ok) return { ok: false, error: res?.error ?? "Payment failed." };

  // Debit succeeded → grant access (reactivate stale pending row if any).
  if (pendingId) {
    const { error: upErr } = await (admin as unknown as {
      from: (t: string) => { update: (v: Record<string, unknown>) => { eq: (k: string, v: string) => Promise<{ error: { message: string } | null }> } };
    })
      .from("enrollments")
      .update({ status: "active", source: "purchase" })
      .eq("id", pendingId);
    if (upErr) return { ok: false, error: upErr.message };
  } else {
    const { error: enrErr } = await (admin as unknown as {
      from: (t: string) => { insert: (v: Record<string, unknown>) => Promise<{ error: { message: string } | null }> };
    })
      .from("enrollments")
      .insert({ course_id: courseId, student_id: user.id, source: "purchase", status: "active" });
    if (enrErr) return { ok: false, error: enrErr.message };
  }

  const walletKey = `wallet:${res.txn_id ?? `${user.id}:${courseId}:${Date.now()}`}`;
  if (promo) await holdPromo(walletKey, promo, { studentId: user.id, kind: "course", refId: courseId, title: courseRow.title, method: "wallet", used: true });
  await recordPaymentEvent({
    kind: "course",
    method: "wallet",
    studentId: user.id,
    amount: toPay,
    title: `${courseRow.title} · ${COURSE_PLAN_LABEL[subscriptionType] ?? subscriptionType}`,
    courseId,
    key: walletKey,
  });
  revalidatePath("/dashboard/courses");
  revalidatePath("/wallet");
  return { ok: true, enrolled: true };
}
