import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, XCircle } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { T } from "@/components/i18n/lang-provider";
import { verifyBookPayment } from "../actions";

export const metadata: Metadata = { title: "Purchase — Bimaristan" };

/** Back from SlickPay: the book opens only if the payment is really confirmed. */
export default async function BookPurchaseComplete({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const { p } = await searchParams;
  const r = p ? await verifyBookPayment(p) : { ok: false as const, error: "Payment not found." };
  return (
    <DashboardShell title="Purchase">
      <div className="mx-auto max-w-md rounded-2xl border border-qcm-line bg-card p-8 text-center dark:border-white/10" data-testid="book-purchase-result">
        {r.ok ? (
          <>
            <CheckCircle2 className="mx-auto size-12 text-qcm-teal" aria-hidden />
            <h2 className="mt-4 text-xl font-semibold text-foreground"><T>Payment confirmed</T></h2>
            <p className="mt-2 text-sm text-qcm-muted dark:text-foreground/70"><T>Your book is now in your library.</T></p>
            <Link href={"slug" in r && r.slug ? `/dashboard/books/${r.slug}` : "/dashboard/books"} className="mt-6 inline-block rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white">
              <T>Open the book</T>
            </Link>
          </>
        ) : (
          <>
            <XCircle className="mx-auto size-12 text-red-600" aria-hidden />
            <h2 className="mt-4 text-xl font-semibold text-foreground"><T>Payment not confirmed</T></h2>
            <p className="mt-2 text-sm text-qcm-muted dark:text-foreground/70"><T>{r.error}</T></p>
            <Link href="/dashboard/books" className="mt-6 inline-block rounded-lg border border-qcm-line px-5 py-2.5 text-sm font-semibold text-foreground dark:border-white/15">
              <T>Back to my books</T>
            </Link>
          </>
        )}
      </div>
    </DashboardShell>
  );
}
