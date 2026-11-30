import "server-only";
import { revalidatePath } from "next/cache";

import { adminDb } from "@/lib/manual-payments";
import { getInvoiceStatus } from "@/lib/slickpay";
import { recordBookPaid } from "@/lib/payment-events";
import { activateBook, bookById, type BookPlan } from "@/lib/books";

type Res = { ok: true; owned: true; slug?: string } | { ok: false; error: string };

function done(slug: string) {
  revalidatePath("/dashboard/books");
  revalidatePath(`/dashboard/books/${slug}`);
}

/** Shared by the return page and the SlickPay webhook. */
export async function confirmBookInvoice(purchaseId: string, studentId: string | null): Promise<Res> {
  const db = adminDb();
  const { data } = await db
    .from("book_purchases")
    .select("id, book_id, student_id, plan, status, slickpay_invoice_id, paid_amount, activated_at")
    .eq("id", purchaseId)
    .maybeSingle();
  const p = data as { id: string; book_id: string; student_id: string; plan: BookPlan; status: string; slickpay_invoice_id: string | null; paid_amount: number | string | null; activated_at: string | null } | null;
  if (!p || (studentId && p.student_id !== studentId)) return { ok: false, error: "Payment not found." };
  const book = await bookById(p.book_id);
  if (!p.slickpay_invoice_id) return p.status === "active" ? { ok: true, owned: true, slug: book?.slug } : { ok: false, error: "No invoice to verify." };
  const status = await getInvoiceStatus(p.slickpay_invoice_id);
  if (status !== "paid") return p.status === "active" ? { ok: true, owned: true, slug: book?.slug } : { ok: false, error: "Payment not completed yet." };
  // only one confirmation wins: clear the invoice id while activating
  const { data: won } = await db
    .from("book_purchases")
    .update({ slickpay_invoice_id: null })
    .eq("id", p.id)
    .eq("slickpay_invoice_id", p.slickpay_invoice_id)
    .select("id");
  if (((won ?? []) as unknown[]).length === 0) return { ok: true, owned: true, slug: book?.slug };
  const g = await activateBook({ bookId: p.book_id, studentId: p.student_id, plan: p.plan, source: "purchase", paidAmount: p.paid_amount === null ? null : Number(p.paid_amount) });
  if (!g.ok) return g;
  await recordBookPaid(p.id, p.slickpay_invoice_id);
  if (book) done(book.slug);
  return { ok: true, owned: true, slug: book?.slug };
}
