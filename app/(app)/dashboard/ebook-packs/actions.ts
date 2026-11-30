"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/supabase/auth";
import { createInvoice } from "@/lib/slickpay";
import { UUID_RE, adminDb } from "@/lib/manual-payments";
import { BOOK_PLAN_LABEL, type BookPlan } from "@/lib/books";
import { bookPackById, confirmBookPackOrder, grantBookPack, packAlreadyCovered, packPlan } from "@/lib/book-packs";

export type PackBuyResult = { ok: true; owned: true; slug?: string } | { ok: true; paymentUrl: string } | { ok: false; error: string };

async function siteUrl(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  return `${host.startsWith("localhost") ? "http" : "https"}://${host}`;
}

async function prepare(packId: string, planIn: string, studentId: string) {
  if (!UUID_RE.test(String(packId))) return { ok: false as const, error: "This pack isn't available." };
  const pack = await bookPackById(packId);
  if (!pack || !pack.active) return { ok: false as const, error: "This pack isn't available." };
  if (pack.books.length < 2) return { ok: false as const, error: "This pack isn't available." };
  const chosen = packPlan(pack, planIn);
  if (!chosen) return { ok: false as const, error: "Choose an option first." };
  if (await packAlreadyCovered(studentId, pack, chosen.plan)) return { ok: false as const, error: "You already have every book of this pack." };
  return { ok: true as const, pack, plan: chosen.plan as BookPlan, price: chosen.price };
}

/** Pay with the wallet: debit, then open every book. */
export async function payBookPackWithWallet(packId: string, planIn: string): Promise<PackBuyResult> {
  const user = await requireUser();
  const r = await prepare(packId, planIn, user.id);
  if (!r.ok) return r;
  const { pack, plan, price } = r;
  if (price <= 0) {
    const g = await grantBookPack({ pack, plan, studentId: user.id, amount: 0, method: "wallet", key: `bpack-free:${user.id}:${pack.id}` });
    return g.ok ? { ok: true, owned: true, slug: pack.slug } : g;
  }
  const supabase = await createClient();
  const { data, error } = await (supabase as unknown as {
    rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
  }).rpc("wallet_debit", {
    p_amount: price,
    p_type: "course_purchase",
    p_ref_type: "course",
    p_ref_id: pack.id,
    p_desc: `Ebook pack: ${pack.title} · ${BOOK_PLAN_LABEL[plan]}`,
  });
  if (error) return { ok: false, error: error.message };
  const res = data as { ok: boolean; error?: string; txn_id?: string };
  if (!res?.ok) return { ok: false, error: res?.error ?? "Payment failed." };
  const { data: o } = await adminDb()
    .from("book_pack_orders")
    .insert({ pack_id: pack.id, student_id: user.id, amount: price, plan, method: "wallet", status: "paid", paid_at: new Date().toISOString() })
    .select("id")
    .single();
  const orderId = (o as { id: string } | null)?.id ?? `${user.id}:${Date.now()}`;
  const g = await grantBookPack({ pack, plan, studentId: user.id, amount: price, method: "wallet", key: `bpack:${orderId}:${res.txn_id ?? "w"}` });
  if (!g.ok) return g;
  revalidatePath("/wallet");
  revalidatePath(`/dashboard/ebook-packs/${pack.slug}`);
  return { ok: true, owned: true, slug: pack.slug };
}

/** Pay by card (SlickPay): the books open when SlickPay confirms the payment. */
export async function payBookPackWithCard(packId: string, planIn: string): Promise<PackBuyResult> {
  const user = await requireUser();
  const r = await prepare(packId, planIn, user.id);
  if (!r.ok) return r;
  const { pack, plan, price } = r;
  if (price <= 0) return payBookPackWithWallet(packId, planIn);
  const db = adminDb();
  const { data, error } = await db
    .from("book_pack_orders")
    .insert({ pack_id: pack.id, student_id: user.id, amount: price, plan, method: "slickpay", status: "pending" })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "Could not start the payment. Try again." };
  const id = (data as { id: string }).id;
  const base = await siteUrl();
  const invoice = await createInvoice({
    amount: price,
    returnUrl: `${base}/dashboard/ebook-packs/complete?o=${id}`,
    itemName: `Ebook pack: ${pack.title} · ${BOOK_PLAN_LABEL[plan]}`,
    customerName: user.full_name ?? undefined,
    customerEmail: user.email ?? undefined,
    reference: `bpack:${id}`,
  });
  if (!invoice.ok) return { ok: false, error: invoice.error };
  await db.from("book_pack_orders").update({ slickpay_invoice_id: invoice.invoiceId }).eq("id", id);
  return { ok: true, paymentUrl: invoice.paymentUrl };
}

export async function verifyBookPackPayment(orderId: string): Promise<PackBuyResult> {
  const user = await requireUser();
  if (!UUID_RE.test(String(orderId))) return { ok: false, error: "Payment not found." };
  const r = await confirmBookPackOrder(orderId, user.id);
  return r.ok ? { ok: true, owned: true, slug: r.slug } : r;
}
