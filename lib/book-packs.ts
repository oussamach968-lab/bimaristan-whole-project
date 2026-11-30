import "server-only";
import { revalidatePath } from "next/cache";

import { adminDb, methodsOf, resolveCoursePayee, type ManualMethod, type Payee } from "@/lib/manual-payments";
import { getInvoiceStatus } from "@/lib/slickpay";
import { recordPaymentEvent } from "@/lib/payment-events";
import { BOOK_COLS, BOOK_PLAN_LABEL, activateBook, bookPlans, toCard, type BookCard, type BookPlan, type BookRow } from "@/lib/books";

/**
 * Ebook packs: several ebooks sold together.
 * Like a single ebook, a pack can be sold with Exam access, 1 Year and/or Lifetime,
 * each with its own price (no price = that option isn't offered). Buying it opens
 * every book of the pack with the chosen option.
 * The money is shared between the books' authors in proportion to each book's own price,
 * so instructor earnings keep working as for single books.
 */

export type PackRow = {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  price_exam: number | string | null;
  price_yearly: number | string | null;
  price_lifetime: number | string | null;
  is_active: boolean;
  created_at: string;
};
export const PACK_COLS = "id, title, slug, description, price_exam, price_yearly, price_lifetime, is_active, created_at";

/** One way to buy the pack: its price, and what the books cost one by one with the same access. */
export type PackPlan = { plan: BookPlan; price: number; separate: number };

export type BookPackCard = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  /** The options it is sold with (Exam, 1 Year, Lifetime), in that order. */
  plans: PackPlan[];
  /** Cheapest option (0 when free or none). */
  fromPrice: number;
  books: BookCard[];
  active: boolean;
};

export function packPlan(pack: BookPackCard, plan: unknown): PackPlan | null {
  return pack.plans.find((p) => p.plan === plan) ?? null;
}

/** A book's own price for this plan (or its nearest plan when it isn't sold with it). */
export function bookPriceFor(b: Pick<BookRow, "price_exam" | "price_yearly" | "price_lifetime">, plan: BookPlan): number {
  const plans = bookPlans(b);
  const same = plans.find((p) => p.plan === plan);
  if (same) return same.price;
  return plans.length ? Math.max(...plans.map((p) => p.price)) : 0;
}

async function cardsFor(packs: PackRow[], onlyPublished: boolean): Promise<BookPackCard[]> {
  if (!packs.length) return [];
  const db = adminDb();
  const { data: it } = await db.from("book_pack_items").select("pack_id, book_id, sort_order").in("pack_id", packs.map((p) => p.id));
  const items = ((it ?? []) as { pack_id: string; book_id: string; sort_order: number }[]).sort((a, b) => a.sort_order - b.sort_order);
  const ids = Array.from(new Set(items.map((i) => i.book_id)));
  const { data: bs } = ids.length ? await db.from("books").select(BOOK_COLS).in("id", ids) : { data: [] };
  const books = new Map(((bs ?? []) as BookRow[]).map((b) => [b.id, b]));
  const counts = new Map<string, number>();
  if (ids.length) {
    const { data: ch } = await db.from("book_chapters").select("book_id").in("book_id", ids);
    for (const c of (ch ?? []) as { book_id: string }[]) counts.set(c.book_id, (counts.get(c.book_id) ?? 0) + 1);
  }
  return packs.map((p) => {
    const rows = items
      .filter((i) => i.pack_id === p.id)
      .map((i) => books.get(i.book_id))
      .filter((b): b is BookRow => !!b && (!onlyPublished || b.status === "published"));
    const plans: PackPlan[] = bookPlans(p).map((x) => ({ plan: x.plan, price: x.price, separate: rows.reduce((s, b) => s + bookPriceFor(b, x.plan), 0) }));
    return {
      id: p.id,
      slug: p.slug,
      title: p.title,
      description: p.description,
      plans,
      fromPrice: plans.length ? Math.min(...plans.map((x) => x.price)) : 0,
      books: rows.map((b) => toCard(b, counts.get(b.id) ?? 0)),
      active: p.is_active,
    };
  });
}

/** Packs students can buy (active, with at least 2 published books). */
export async function activeBookPacks(): Promise<BookPackCard[]> {
  const { data } = await adminDb().from("book_packs").select(PACK_COLS).eq("is_active", true).order("created_at", { ascending: false });
  return (await cardsFor((data ?? []) as PackRow[], true)).filter((p) => p.books.length >= 2 && p.plans.length > 0);
}

export async function allBookPacks(): Promise<BookPackCard[]> {
  const { data } = await adminDb().from("book_packs").select(PACK_COLS).order("created_at", { ascending: false });
  return cardsFor((data ?? []) as PackRow[], false);
}

export async function bookPackBySlug(slug: string, onlyActive = true): Promise<BookPackCard | null> {
  let q = adminDb().from("book_packs").select(PACK_COLS).eq("slug", slug);
  if (onlyActive) q = q.eq("is_active", true);
  const { data } = await q.maybeSingle();
  if (!data) return null;
  const [card] = await cardsFor([data as PackRow], onlyActive);
  return card ?? null;
}

export async function bookPackById(id: string): Promise<BookPackCard | null> {
  const { data } = await adminDb().from("book_packs").select(PACK_COLS).eq("id", id).maybeSingle();
  if (!data) return null;
  const [card] = await cardsFor([data as PackRow], false);
  return card ?? null;
}

/** The books of this pack the student already has (active, not ended). */
export async function ownedInPack(studentId: string, bookIds: string[]): Promise<string[]> {
  if (!bookIds.length) return [];
  const { data } = await adminDb()
    .from("book_purchases")
    .select("book_id, status, expires_at")
    .eq("student_id", studentId)
    .in("book_id", bookIds);
  return ((data ?? []) as { book_id: string; status: string; expires_at: string | null }[])
    .filter((p) => p.status === "active" && (!p.expires_at || new Date(p.expires_at).getTime() > Date.now()))
    .map((p) => p.book_id);
}

/** True when the student already has every book of the pack for at least as long as this option gives. */
export async function packAlreadyCovered(studentId: string, pack: BookPackCard, plan: BookPlan): Promise<boolean> {
  const { data } = await adminDb()
    .from("book_purchases")
    .select("book_id, status, expires_at")
    .eq("student_id", studentId)
    .in("book_id", pack.books.map((b) => b.id));
  const rows = ((data ?? []) as { book_id: string; status: string; expires_at: string | null }[]).filter((r) => r.status === "active");
  const newEnd = plan === "lifetime" ? Infinity : Date.now() + (plan === "yearly" ? 365 : 30) * 86_400_000;
  return pack.books.every((b) => {
    const r = rows.find((x) => x.book_id === b.id);
    if (!r) return false;
    const end = r.expires_at === null ? Infinity : new Date(r.expires_at).getTime();
    return end >= newEnd;
  });
}

/** Open every book of the pack and record the sale, shared between the books' authors. */
export async function grantBookPack(input: {
  pack: BookPackCard;
  plan: BookPlan;
  studentId: string;
  amount: number;
  method: "wallet" | "slickpay" | ManualMethod;
  key: string;
  /** BaridiMob / CCP: who received the money and who confirmed it. */
  payeeId?: string | null;
  reviewedBy?: string | null;
  manualPaymentId?: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const { pack, plan } = input;
  const { data: ex } = await adminDb()
    .from("book_purchases")
    .select("book_id, status, expires_at")
    .eq("student_id", input.studentId)
    .in("book_id", pack.books.map((b) => b.id));
  const mine = new Map(((ex ?? []) as { book_id: string; status: string; expires_at: string | null }[]).filter((p) => p.status === "active").map((p) => [p.book_id, p.expires_at]));
  const newEnd = plan === "lifetime" ? Infinity : Date.now() + (plan === "yearly" ? 365 : 30) * 86_400_000;
  for (const b of pack.books) {
    // never shorten an access the student already has (e.g. a lifetime book in an exam pack)
    if (mine.has(b.id)) {
      const end = mine.get(b.id);
      const cur = end === null || end === undefined ? Infinity : new Date(end).getTime();
      if (cur >= newEnd) continue;
    }
    const g = await activateBook({ bookId: b.id, studentId: input.studentId, plan, source: "purchase", paidAmount: null });
    if (!g.ok) return g;
  }
  // share of the price for each book, by its own price (the last one takes the rounding)
  const weights = pack.books.map((b) => Math.max(0, b.plans.find((p) => p.plan === plan)?.price ?? Math.max(0, ...b.plans.map((p) => p.price))));
  const sum = weights.reduce((s, w) => s + w, 0);
  let left = Math.round(input.amount);
  for (let i = 0; i < pack.books.length; i++) {
    const b = pack.books[i];
    const share = i === pack.books.length - 1 ? left : Math.round((input.amount * (sum > 0 ? weights[i] / sum : 1 / pack.books.length)));
    left -= share;
    if (share > 0) {
      await recordPaymentEvent({
        kind: "book",
        method: input.method,
        studentId: input.studentId,
        amount: share,
        title: `${b.title} · ${pack.title} (pack, ${BOOK_PLAN_LABEL[plan]})`,
        bookId: b.id,
        key: `${input.key}:${b.id}`,
        ...(input.payeeId !== undefined ? { payeeId: input.payeeId } : {}),
        ...(input.reviewedBy ? { reviewedBy: input.reviewedBy } : {}),
        ...(input.manualPaymentId ? { manualPaymentId: input.manualPaymentId } : {}),
      });
    }
  }
  revalidatePath("/dashboard/books");
  return { ok: true };
}

/** Back from SlickPay or the webhook: open the books only if the invoice is really paid. */
export async function confirmBookPackOrder(orderId: string, studentId: string | null): Promise<{ ok: true; slug?: string } | { ok: false; error: string }> {
  const db = adminDb();
  const { data } = await db.from("book_pack_orders").select("id, pack_id, student_id, amount, plan, status, slickpay_invoice_id").eq("id", orderId).maybeSingle();
  const o = data as { id: string; pack_id: string; student_id: string; amount: number | string; plan: BookPlan | null; status: string; slickpay_invoice_id: string | null } | null;
  if (!o || (studentId && o.student_id !== studentId)) return { ok: false, error: "Payment not found." };
  const pack = await bookPackById(o.pack_id);
  if (o.status === "paid") return { ok: true, slug: pack?.slug };
  if (!o.slickpay_invoice_id) return { ok: false, error: "No invoice to verify." };
  if ((await getInvoiceStatus(o.slickpay_invoice_id)) !== "paid") return { ok: false, error: "Payment not completed yet." };
  // only one confirmation wins
  const { data: won } = await db
    .from("book_pack_orders")
    .update({ status: "paid", paid_at: new Date().toISOString() })
    .eq("id", o.id)
    .eq("status", "pending")
    .select("id");
  if (((won ?? []) as unknown[]).length === 0) return { ok: true, slug: pack?.slug };
  if (!pack) return { ok: false, error: "This pack isn't available." };
  const g = await grantBookPack({ pack, plan: o.plan ?? "lifetime", studentId: o.student_id, amount: Number(o.amount), method: "slickpay", key: `bpack:${o.id}:${o.slickpay_invoice_id}` });
  if (!g.ok) return g;
  return { ok: true, slug: pack.slug };
}

/**
 * BaridiMob / CCP for a pack: only when every book is by the same author, every
 * book accepts BaridiMob / CCP, and that author has an account to receive it.
 */
export async function bookPackManual(pack: BookPackCard): Promise<{ payee: Payee; methods: ManualMethod[] } | null> {
  if (pack.books.length < 2) return null;
  const { data } = await adminDb().from("books").select("id, instructor_id, payment_methods").in("id", pack.books.map((b) => b.id));
  const rows = (data ?? []) as { id: string; instructor_id: string | null; payment_methods: string[] | null }[];
  if (rows.length !== pack.books.length) return null;
  const authors = new Set(rows.map((r) => r.instructor_id));
  const author = rows[0]?.instructor_id ?? null;
  if (!author || authors.size !== 1) return null;
  if (!rows.every((r) => (r.payment_methods ?? []).includes("manual"))) return null;
  const payee = await resolveCoursePayee(author);
  if (!payee) return null;
  const methods = methodsOf(payee.account);
  return methods.length ? { payee, methods } : null;
}
