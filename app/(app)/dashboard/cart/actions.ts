"use server";

import { recordPaymentEvent } from "@/lib/payment-events";
import { checkPromo, discountOf, holdPromo, normalizeCode, type PromoCheck } from "@/lib/promo-codes";
import { courseWaysError } from "@/lib/manual-payments";
import { revalidatePath } from "next/cache";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";
import { getCart } from "@/lib/cart-loader";

export type CartActionResult = { ok: true } | { ok: false; error: string };
export type CheckoutResult = { ok: true; enrolled: number } | { ok: false; error: string };

/** Add a course to the cart (no-op if already there or already enrolled). */
export async function addToCart(courseId: string): Promise<CartActionResult> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in." };

  const admin = createAdminClient();
  // Already actively enrolled? Then don't add.
  const { data: enr } = await (admin as unknown as {
    from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { limit: (n: number) => Promise<{ data: unknown[] | null }> } } } } };
  })
    .from("enrollments").select("id")
    .eq("student_id", me.id).eq("course_id", courseId).eq("status", "active").limit(1);
  if ((enr?.length ?? 0) > 0) return { ok: false, error: "You already own this course." };

  const supabase = await createClient();
  const { error } = await (supabase as unknown as {
    from: (t: string) => { upsert: (v: unknown, o: unknown) => Promise<{ error: { message: string } | null }> };
  })
    .from("cart_items")
    .upsert({ user_id: me.id, course_id: courseId }, { onConflict: "user_id,course_id", ignoreDuplicates: true });
  if (error) return { ok: false, error: error.message };

  revalidatePath("/dashboard/cart");
  return { ok: true };
}

export async function removeFromCart(courseId: string): Promise<CartActionResult> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in." };
  const supabase = await createClient();
  const { error } = await (supabase as unknown as {
    from: (t: string) => { delete: () => { eq: (k: string, v: string) => { eq: (k: string, v: string) => Promise<{ error: { message: string } | null }> } } };
  })
    .from("cart_items").delete().eq("user_id", me.id).eq("course_id", courseId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/dashboard/cart");
  return { ok: true };
}

/** Pay for the whole cart with wallet balance, enroll in all, clear the cart. */
/**
 * A promo code on the cart: it is checked on each course it can apply to
 * (a fixed amount is taken once from those courses together, shared by price).
 * Returns the price to pay for each course.
 */
async function cartWithPromo(
  studentId: string,
  items: { courseId: string; price: number }[],
  code: string
): Promise<{ ok: true; prices: Map<string, number>; check: Extract<PromoCheck, { ok: true }> } | { ok: false; error: string }> {
  let first: Extract<PromoCheck, { ok: true }> | null = null;
  let lastError = "This promo code can't be used on these courses.";
  const eligible: { courseId: string; price: number }[] = [];
  for (const it of items) {
    if (it.price <= 0) continue;
    const c = await checkPromo({ code, studentId, kind: "course", refId: it.courseId, amount: it.price });
    if (c.ok) {
      eligible.push(it);
      first = first ?? c;
    } else lastError = c.error;
  }
  if (!first) return { ok: false, error: lastError };
  const base = eligible.reduce((s, i) => s + i.price, 0);
  const totalDiscount = discountOf(first.promo, base);
  const prices = new Map(items.map((i) => [i.courseId, i.price]));
  let left = totalDiscount;
  eligible.forEach((it, n) => {
    const share = n === eligible.length - 1 ? left : Math.min(left, Math.round((totalDiscount * it.price) / base));
    left -= share;
    prices.set(it.courseId, it.price - share);
  });
  return { ok: true, prices, check: { ...first, original: base, discount: totalDiscount, final: base - totalDiscount } };
}

/** What the cart costs with this code (for the page; checkout checks again). */
export async function previewCartPromo(code: string): Promise<{ ok: true; total: number; discount: number; label: string } | { ok: false; error: string }> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in." };
  const cart = await getCart(me.id);
  if (cart.items.length === 0) return { ok: false, error: "Your cart is empty." };
  const r = await cartWithPromo(me.id, cart.items, normalizeCode(code));
  if (!r.ok) return r;
  return { ok: true, total: cart.total - r.check.discount, discount: r.check.discount, label: r.check.label };
}

export async function checkoutCartWithWallet(promoCode?: string | null): Promise<CheckoutResult> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in." };

  const cart = await getCart(me.id);
  if (cart.items.length === 0) return { ok: false, error: "Your cart is empty." };
  if (cart.total <= 0) return { ok: false, error: "Nothing to pay for." };
  const walletErr = await courseWaysError(cart.items.map((i) => i.courseId), "wallet");
  if (walletErr) return { ok: false, error: walletErr };
  let promo: Extract<Awaited<ReturnType<typeof cartWithPromo>>, { ok: true }> | null = null;
  if (promoCode) {
    const r = await cartWithPromo(me.id, cart.items, normalizeCode(promoCode));
    if (!r.ok) return { ok: false, error: r.error };
    promo = r;
  }
  const priceOf = (courseId: string, fallback: number) => (promo ? promo.prices.get(courseId) ?? fallback : fallback);
  const total = promo ? cart.total - promo.check.discount : cart.total;

  const supabase = await createClient();
  const admin = createAdminClient();

  // 1. Debit the total atomically (checks balance, writes one ledger row).
  //    A 100% promo code leaves nothing to pay: no debit.
  let res: { ok: boolean; error?: string; txn_id?: string } = { ok: true, txn_id: `promo-${me.id}-${Date.now()}` };
  if (total > 0) {
    const { data, error } = await (supabase as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
    }).rpc("wallet_debit", {
      p_amount: total,
      p_type: "course_purchase",
      p_ref_type: "cart",
      p_ref_id: null,
      p_desc: `Cart checkout (${cart.items.length} courses)`,
    });
    if (error) return { ok: false, error: error.message };
    res = data as { ok: boolean; error?: string; txn_id?: string };
    if (!res?.ok) return { ok: false, error: res?.error ?? "Payment failed." };
  }

  // 2. Enroll in each course (idempotent).
  let enrolled = 0;
  for (const item of cart.items) {
    const { data: existing } = await (admin as unknown as {
      from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { limit: (n: number) => Promise<{ data: unknown[] | null }> } } } } };
    })
      .from("enrollments").select("id")
      .eq("student_id", me.id).eq("course_id", item.courseId).eq("status", "active").limit(1);
    if ((existing?.length ?? 0) > 0) continue;
    await (admin as unknown as {
      from: (t: string) => { insert: (v: Record<string, unknown>) => Promise<{ error: { message: string } | null }> };
    })
      .from("enrollments")
      .insert({ course_id: item.courseId, student_id: me.id, source: "purchase", status: "active" });
    enrolled += 1;
  }

  // One confirmed payment per course (each course's money goes to its instructor).
  const txn = res.txn_id ?? `${me.id}:${Date.now()}`;
  if (promo) {
    await holdPromo(`wallet:${txn}`, promo.check, { studentId: me.id, kind: "course", refId: null, title: `Cart (${cart.items.length} courses)`, method: "wallet", used: true });
  }
  for (const item of cart.items) {
    await recordPaymentEvent({
      kind: "course",
      method: "wallet",
      studentId: me.id,
      amount: priceOf(item.courseId, item.price),
      title: item.title,
      courseId: item.courseId,
      key: `wallet:${txn}:${item.courseId}`,
    });
  }

  // 3. Clear the cart.
  await (admin as unknown as {
    from: (t: string) => { delete: () => { eq: (k: string, v: string) => Promise<{ error: { message: string } | null }> } };
  })
    .from("cart_items").delete().eq("user_id", me.id);

  revalidatePath("/dashboard/cart");
  revalidatePath("/dashboard/courses");
  revalidatePath("/wallet");
  return { ok: true, enrolled };
}
