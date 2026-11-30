"use server";

import { recordPackPaid } from "@/lib/payment-events";
import { checkPromo, holdPromo, type PromoCheck } from "@/lib/promo-codes";
import { createAdminClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";
import { createInvoice, getInvoiceStatus } from "@/lib/slickpay";
import { courseWaysError } from "@/lib/manual-payments";

export type BuyPackResult =
  | { ok: true; enrolled: true }
  | { ok: true; redirectUrl: string }
  | { ok: false; error: string };

function adminDb() {
  return createAdminClient() as unknown as {
    from: (t: string) => {
      select: (c: string) => {
        eq: (k: string, v: string) => {
          maybeSingle: <T>() => Promise<{ data: T | null }>;
          in: (k: string, v: string[]) => { eq: (k: string, v: string) => Promise<{ data: unknown }> };
        } & Promise<{ data: unknown }>;
      };
      insert: (v: unknown) => { select: (c: string) => { single: <T>() => Promise<{ data: T | null; error: unknown }> } } & Promise<{ error: { message: string } | null }>;
      update: (v: Record<string, unknown>) => {
        eq: (k: string, v: string) => { in: (k: string, v: string[]) => { eq: (k: string, v: string) => Promise<{ error: { message: string } | null }> } };
      };
    };
  };
}

async function packCourseIds(packId: string): Promise<string[]> {
  const { data } = await (adminDb() as unknown as {
    from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => Promise<{ data: unknown }> } };
  })
    .from("course_pack_items").select("course_id").eq("pack_id", packId);
  return ((data ?? []) as { course_id: string }[]).map((r) => r.course_id);
}

async function activeCourseIds(userId: string, courseIds: string[]): Promise<Set<string>> {
  const { data } = await (adminDb() as unknown as {
    from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { in: (k: string, v: string[]) => { eq: (k: string, v: string) => Promise<{ data: unknown }> } } } };
  })
    .from("enrollments").select("course_id")
    .eq("student_id", userId).in("course_id", courseIds).eq("status", "active");
  return new Set(((data ?? []) as { course_id: string }[]).map((r) => r.course_id));
}

export async function buyPack(packId: string, promoCode?: string | null): Promise<BuyPackResult> {
  const user = await getAppUser();
  if (!user) return { ok: false, error: "Please sign in." };

  const db = adminDb();
  const { data: pack } = await db
    .from("course_packs").select("id, title, price, is_active")
    .eq("id", packId)
    .maybeSingle<{ id: string; title: string; price: number | string | null; is_active: boolean }>();
  if (!pack || !pack.is_active) return { ok: false, error: "This pack isn't available." };

  const courseIds = await packCourseIds(packId);
  if (courseIds.length === 0) return { ok: false, error: "This pack has no courses yet." };

  const alreadyActive = await activeCourseIds(user.id, courseIds);
  const toEnroll = courseIds.filter((c) => !alreadyActive.has(c));
  if (toEnroll.length === 0) return { ok: true, enrolled: true };
  if (Number(pack.price ?? 0) > 0) {
    const wayErr = await courseWaysError(toEnroll, "slickpay");
    if (wayErr) return { ok: false, error: wayErr };
  }

  // Courses already holding a pending (revoked) row from an earlier attempt.
  const { data: pendingData } = await (adminDb() as unknown as {
    from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { in: (k: string, v: string[]) => { eq: (k: string, v: string) => Promise<{ data: unknown }> } } } };
  })
    .from("enrollments").select("course_id")
    .eq("student_id", user.id).in("course_id", toEnroll).eq("status", "revoked");
  const alreadyPending = new Set(
    ((pendingData ?? []) as { course_id: string }[]).map((r) => r.course_id)
  );

  const price = Number(pack.price ?? 0);
  let promo: Extract<PromoCheck, { ok: true }> | null = null;
  if (promoCode && price > 0) {
    const c = await checkPromo({ code: promoCode, studentId: user.id, kind: "pack", refId: packId, amount: price });
    if (!c.ok) return { ok: false, error: c.error };
    promo = c;
  }
  const toPay = promo ? promo.final : price;

  // FREE pack (or a 100% promo code) → enroll in all missing courses immediately.
  if (price <= 0 || toPay <= 0) {
    if (promo) {
      await holdPromo(`pack:promo:${user.id}:${packId}:${Date.now()}`, promo, { studentId: user.id, kind: "pack", refId: packId, title: pack.title, method: "promo", used: true });
    }
    for (const courseId of toEnroll) {
      if (alreadyPending.has(courseId)) {
        await db.from("enrollments")
          .update({ status: "active" })
          .eq("student_id", user.id).in("course_id", [courseId]).eq("status", "revoked");
      } else {
        await db.from("enrollments").insert({
          student_id: user.id, course_id: courseId, source: "admin_grant", status: "active",
        });
      }
    }
    return { ok: true, enrolled: true };
  }

  // PAID pack → pending (revoked) enrollments, then one SlickPay invoice.
  for (const courseId of toEnroll) {
    if (alreadyPending.has(courseId)) continue;
    await db.from("enrollments").insert({
      student_id: user.id, course_id: courseId, source: "purchase", status: "revoked",
    });
  }
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const invoice = await createInvoice({
    amount: toPay,
    itemName: pack.title,
    returnUrl: `${base}/dashboard/explore/pack-complete?pack=${packId}`,
    customerName: user.full_name ?? undefined,
    customerEmail: user.email ?? undefined,
    reference: `pack:${packId}`,
  });
  if (!invoice.ok) return { ok: false, error: invoice.error };

  await holdPromo(`pack:${invoice.invoiceId}`, promo, { studentId: user.id, kind: "pack", refId: packId, title: pack.title, method: "slickpay", used: false });

  // Tag the pending enrollments with the invoice id for verification.
  await db.from("enrollments")
    .update({ slickpay_invoice_id: invoice.invoiceId })
    .eq("student_id", user.id).in("course_id", toEnroll).eq("status", "revoked");

  return { ok: true, redirectUrl: invoice.paymentUrl };
}

export async function verifyPackPayment(packId: string): Promise<BuyPackResult> {
  const user = await getAppUser();
  if (!user) return { ok: false, error: "Please sign in." };

  const courseIds = await packCourseIds(packId);
  if (courseIds.length === 0) return { ok: false, error: "This pack has no courses." };

  // Find the user's pending (revoked) enrollments for these courses.
  const { data: pendingData } = await (adminDb() as unknown as {
    from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { in: (k: string, v: string[]) => { eq: (k: string, v: string) => Promise<{ data: unknown }> } } } };
  })
    .from("enrollments").select("course_id, slickpay_invoice_id")
    .eq("student_id", user.id).in("course_id", courseIds).eq("status", "revoked");

  const pending = (pendingData ?? []) as { course_id: string; slickpay_invoice_id: string | null }[];
  if (pending.length === 0) return { ok: true, enrolled: true }; // already activated

  const invoiceId = pending.find((p) => p.slickpay_invoice_id)?.slickpay_invoice_id;
  if (!invoiceId) return { ok: false, error: "No payment to verify." };

  const status = await getInvoiceStatus(invoiceId);
  if (status !== "paid") return { ok: false, error: "Payment not confirmed yet." };

  // Activate all pending pack enrollments.
  await adminDb().from("enrollments")
    .update({ status: "active" })
    .eq("student_id", user.id).in("course_id", courseIds).eq("status", "revoked");
  await recordPackPaid(packId, user.id, "slickpay", `pack:${invoiceId}`);

  return { ok: true, enrolled: true };
}

/** Pay for a pack with wallet balance (atomic debit, then enroll in all courses). */
export async function buyPackWithWallet(packId: string, promoCode?: string | null): Promise<BuyPackResult> {
  const user = await getAppUser();
  if (!user) return { ok: false, error: "Please sign in." };

  const db = adminDb();
  const { data: pack } = await db
    .from("course_packs").select("id, title, price, is_active")
    .eq("id", packId)
    .maybeSingle<{ id: string; title: string; price: number | string | null; is_active: boolean }>();
  if (!pack || !pack.is_active) return { ok: false, error: "This pack isn't available." };

  const courseIds = await packCourseIds(packId);
  if (courseIds.length === 0) return { ok: false, error: "This pack has no courses yet." };

  const alreadyActive = await activeCourseIds(user.id, courseIds);
  const toEnroll = courseIds.filter((c) => !alreadyActive.has(c));
  if (toEnroll.length === 0) return { ok: true, enrolled: true };
  if (Number(pack.price ?? 0) > 0) {
    const wayErr = await courseWaysError(toEnroll, "wallet");
    if (wayErr) return { ok: false, error: wayErr };
  }

  const price = Number(pack.price ?? 0);
  let promo: Extract<PromoCheck, { ok: true }> | null = null;
  if (promoCode && price > 0) {
    const c = await checkPromo({ code: promoCode, studentId: user.id, kind: "pack", refId: packId, amount: price });
    if (!c.ok) return { ok: false, error: c.error };
    promo = c;
  }
  const toPay = promo ? promo.final : price;

  // Free pack (or a 100% promo code) → just enroll (reactivate revoked rows if any).
  if (price <= 0 || toPay <= 0) {
    if (promo) {
      await holdPromo(`pack:promo:${user.id}:${packId}:${Date.now()}`, promo, { studentId: user.id, kind: "pack", refId: packId, title: pack.title, method: "promo", used: true });
    }
    for (const courseId of toEnroll) {
      const ex = await (createAdminClient() as unknown as {
        from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { limit: (n: number) => Promise<{ data: unknown[] | null }> } } } } };
      })
        .from("enrollments").select("id")
        .eq("student_id", user.id).eq("course_id", courseId).eq("status", "revoked").limit(1);
      const exId = ((ex.data ?? []) as { id: string }[])[0]?.id;
      if (exId) {
        await db.from("enrollments").update({ status: "active" }).eq("id", exId);
      } else {
        await db.from("enrollments").insert({
          student_id: user.id, course_id: courseId, source: "admin_grant", status: "active",
        });
      }
    }
    return { ok: true, enrolled: true };
  }

  // Paid pack → atomic wallet debit for the pack price, then enroll in all.
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data, error } = await (supabase as unknown as {
    rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
  }).rpc("wallet_debit", {
    p_amount: toPay,
    p_type: "course_purchase",
    p_ref_type: "course_pack",
    p_ref_id: packId,
    p_desc: `Pack: ${pack.title}`,
  });
  if (error) return { ok: false, error: error.message };
  const res = data as { ok: boolean; error?: string; txn_id?: string };
  if (!res?.ok) return { ok: false, error: res?.error ?? "Payment failed." };

  for (const courseId of toEnroll) {
    // If a revoked row exists from a previous attempt, activate it instead of inserting.
    const existing = await (createAdminClient() as unknown as {
      from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { limit: (n: number) => Promise<{ data: unknown[] | null }> } } } } };
    })
      .from("enrollments").select("id")
      .eq("student_id", user.id).eq("course_id", courseId).eq("status", "revoked").limit(1);
    const existingId = ((existing.data ?? []) as { id: string }[])[0]?.id;
    if (existingId) {
      await db.from("enrollments")
        .update({ status: "active", source: "purchase" })
        .eq("id", existingId);
    } else {
      await db.from("enrollments").insert({
        student_id: user.id, course_id: courseId, source: "purchase", status: "active",
      });
    }
  }
  const walletKey = `wallet:${res.txn_id ?? `${user.id}:${packId}:${Date.now()}`}`;
  if (promo) await holdPromo(walletKey, promo, { studentId: user.id, kind: "pack", refId: packId, title: pack.title, method: "wallet", used: true });
  await recordPackPaid(packId, user.id, "wallet", walletKey);
  return { ok: true, enrolled: true };
}
