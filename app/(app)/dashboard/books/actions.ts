"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/supabase/auth";
import { createInvoice } from "@/lib/slickpay";
import { confirmBookInvoice } from "@/lib/book-payments";
import { UUID_RE, adminDb } from "@/lib/manual-payments";
import { recordPaymentEvent } from "@/lib/payment-events";
import { checkPromo, holdPromo, type PromoCheck } from "@/lib/promo-codes";
import { BOOK_PLAN_LABEL, activateBook, bookById, bookPlans, isFreeBook, type BookPlan, type BookRow } from "@/lib/books";

type OkPromo = Extract<PromoCheck, { ok: true }>;
export type BuyResult = { ok: true; owned: true } | { ok: true; paymentUrl: string } | { ok: false; error: string };

const isPlan = (p: unknown): p is BookPlan => p === "exam" || p === "yearly" || p === "lifetime";

async function siteUrl(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  return `${host.startsWith("localhost") ? "http" : "https"}://${host}`;
}

function done(slug: string) {
  revalidatePath("/dashboard/books");
  revalidatePath(`/dashboard/books/${slug}`);
}

/** Load the book and the price of the chosen plan, after the usual checks. */
async function prepare(bookId: string, plan: string, studentId: string) {
  if (!UUID_RE.test(String(bookId))) return { ok: false as const, error: "This book isn't available." };
  const book = await bookById(bookId);
  if (!book || book.status !== "published") return { ok: false as const, error: "This book isn't available." };
  const { data: own } = await adminDb().from("book_purchases").select("status, expires_at").eq("book_id", bookId).eq("student_id", studentId).maybeSingle();
  const o = own as { status: string; expires_at: string | null } | null;
  const active = !!o && o.status === "active" && (!o.expires_at || new Date(o.expires_at).getTime() > Date.now());
  if (isFreeBook(book)) return { ok: true as const, book, price: 0, free: true, active };
  if (!isPlan(plan)) return { ok: false as const, error: "Choose a plan first." };
  const found = bookPlans(book).find((p) => p.plan === plan);
  if (!found) return { ok: false as const, error: "That plan is not available." };
  return { ok: true as const, book, price: found.price, free: found.price === 0, active };
}

async function promoFor(code: string | null | undefined, studentId: string, book: BookRow, price: number, key?: string | null) {
  if (!code || !(price > 0)) return { ok: true as const, promo: null as OkPromo | null };
  const c = await checkPromo({ code, studentId, kind: "book", refId: book.id, amount: price, key: key ?? null });
  if (!c.ok) return c;
  return { ok: true as const, promo: c };
}

/** Free book, a free plan, or a promo code that makes it free: give it now. */
export async function getBookFree(bookId: string, plan: string, promoCode?: string | null): Promise<BuyResult> {
  const user = await requireUser();
  const r = await prepare(bookId, plan, user.id);
  if (!r.ok) return r;
  if (r.active) return { ok: true, owned: true };
  const pc = await promoFor(promoCode, user.id, r.book, r.price);
  if (!pc.ok) return pc;
  const final = pc.promo ? pc.promo.final : r.price;
  if (final > 0) return { ok: false, error: "This plan isn't free. Choose a way to pay." };
  const g = await activateBook({
    bookId: r.book.id,
    studentId: user.id,
    plan: r.free && isFreeBook(r.book) ? "free" : (plan as BookPlan),
    source: pc.promo ? "promo" : "free",
    paidAmount: 0,
  });
  if (!g.ok) return g;
  if (pc.promo) await holdPromo(`book:${g.id}:${Date.now()}`, pc.promo, { studentId: user.id, kind: "book", refId: r.book.id, title: r.book.title, method: "promo", used: true });
  done(r.book.slug);
  return { ok: true, owned: true };
}

/** Pay with the wallet balance (atomic debit, then access). */
export async function payBookWithWallet(bookId: string, plan: string, promoCode?: string | null): Promise<BuyResult> {
  const user = await requireUser();
  const r = await prepare(bookId, plan, user.id);
  if (!r.ok) return r;
  if (r.active) return { ok: true, owned: true };
  if (!(r.price > 0)) return getBookFree(bookId, plan, promoCode);
  if (!(r.book.payment_methods ?? []).includes("wallet")) return { ok: false, error: "This book can't be paid with the wallet." };
  const pc = await promoFor(promoCode, user.id, r.book, r.price);
  if (!pc.ok) return pc;
  const toPay = pc.promo ? pc.promo.final : r.price;
  if (toPay <= 0) return getBookFree(bookId, plan, promoCode);

  const supabase = await createClient();
  const { data, error } = await (supabase as unknown as {
    rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
  }).rpc("wallet_debit", {
    p_amount: toPay,
    p_type: "course_purchase",
    p_ref_type: "course",
    p_ref_id: r.book.id,
    p_desc: `Ebook: ${r.book.title}`,
  });
  if (error) return { ok: false, error: error.message };
  const res = data as { ok: boolean; error?: string; txn_id?: string };
  if (!res?.ok) return { ok: false, error: res?.error ?? "Payment failed." };

  const g = await activateBook({ bookId: r.book.id, studentId: user.id, plan: plan as BookPlan, source: "purchase", paidAmount: toPay });
  if (!g.ok) return g;
  const key = `wallet:${res.txn_id ?? `${user.id}:${r.book.id}:${Date.now()}`}`;
  if (pc.promo) await holdPromo(key, pc.promo, { studentId: user.id, kind: "book", refId: r.book.id, title: r.book.title, method: "wallet", used: true });
  await recordPaymentEvent({
    kind: "book",
    method: "wallet",
    studentId: user.id,
    amount: toPay,
    title: `${r.book.title} · ${BOOK_PLAN_LABEL[plan as BookPlan]}`,
    bookId: r.book.id,
    key,
  });
  done(r.book.slug);
  revalidatePath("/wallet");
  return { ok: true, owned: true };
}

/** Pay by card (SlickPay): a pending purchase + an invoice; activated when SlickPay says paid. */
export async function payBookWithCard(bookId: string, plan: string, promoCode?: string | null): Promise<BuyResult> {
  const user = await requireUser();
  const r = await prepare(bookId, plan, user.id);
  if (!r.ok) return r;
  if (r.active) return { ok: true, owned: true };
  if (!(r.price > 0)) return getBookFree(bookId, plan, promoCode);
  if (!(r.book.payment_methods ?? []).includes("slickpay")) return { ok: false, error: "This book can't be paid by card." };

  const db = adminDb();
  // one row per student and book: reuse it (it stays inactive until paid)
  const { data: ex } = await db.from("book_purchases").select("id, status").eq("book_id", r.book.id).eq("student_id", user.id).maybeSingle();
  const row = ex as { id: string; status: string } | null;
  const pc = await promoFor(promoCode, user.id, r.book, r.price, row ? `book:${row.id}` : null);
  if (!pc.ok) return pc;
  const toPay = pc.promo ? pc.promo.final : r.price;
  if (toPay <= 0) return getBookFree(bookId, plan, promoCode);

  let id = row?.id ?? null;
  if (!id) {
    const { data, error } = await db
      .from("book_purchases")
      .insert({ book_id: r.book.id, student_id: user.id, plan, status: "pending", source: "purchase", paid_amount: toPay })
      .select("id")
      .single();
    if (error || !data) return { ok: false, error: "Could not start the payment. Try again." };
    id = (data as { id: string }).id;
  }

  const base = await siteUrl();
  const invoice = await createInvoice({
    amount: toPay,
    returnUrl: `${base}/dashboard/books/purchase-complete?p=${id}`,
    itemName: `Ebook: ${r.book.title}`,
    customerName: user.full_name ?? undefined,
    customerEmail: user.email ?? undefined,
    reference: `book:${id}`,
  });
  if (!invoice.ok) return { ok: false, error: invoice.error };
  // the access opens only when this payment is confirmed
  await db.from("book_purchases").update({ slickpay_invoice_id: invoice.invoiceId, paid_amount: toPay, plan, status: "pending" }).eq("id", id);
  await holdPromo(`book:${id}`, pc.promo, { studentId: user.id, kind: "book", refId: r.book.id, title: r.book.title, method: "slickpay", used: false });
  return { ok: true, paymentUrl: invoice.paymentUrl };
}

/** Back from SlickPay: activate only if the invoice is really paid. */
export async function verifyBookPayment(purchaseId: string): Promise<BuyResult & { slug?: string }> {
  const user = await requireUser();
  if (!UUID_RE.test(String(purchaseId))) return { ok: false, error: "Payment not found." };
  const r = await confirmBookInvoice(purchaseId, user.id);
  return r;
}

