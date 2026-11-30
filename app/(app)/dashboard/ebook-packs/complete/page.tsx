import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, XCircle } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { T } from "@/components/i18n/lang-provider";
import { verifyBookPackPayment } from "../actions";

export const metadata: Metadata = { title: "Purchase — Bimaristan" };

/** Back from SlickPay: the books open only if the payment is really confirmed. */
export default async function BookPackComplete({ searchParams }: { searchParams: Promise<{ o?: string }> }) {
  const { o } = await searchParams;
  const r = o ? await verifyBookPackPayment(o) : { ok: false as const, error: "Payment not found." };
  return (
    <DashboardShell title="Purchase">
      <div className="mx-auto max-w-md rounded-2xl border border-qcm-line bg-card p-8 text-center dark:border-white/10" data-testid="pack-purchase-result">
        {r.ok ? (
          <>
            <CheckCircle2 className="mx-auto size-12 text-qcm-teal" aria-hidden />
            <h2 className="mt-4 text-xl font-semibold text-foreground"><T>Payment confirmed</T></h2>
            <p className="mt-2 text-sm text-qcm-muted dark:text-foreground/70"><T>The books of the pack are now in your library.</T></p>
            <Link href="/dashboard/books" className="mt-6 inline-block rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white"><T>Open my bookshelf</T></Link>
          </>
        ) : (
          <>
            <XCircle className="mx-auto size-12 text-red-600" aria-hidden />
            <h2 className="mt-4 text-xl font-semibold text-foreground"><T>Payment not confirmed</T></h2>
            <p className="mt-2 text-sm text-qcm-muted dark:text-foreground/70"><T>{"error" in r ? r.error : ""}</T></p>
            <Link href="/dashboard/books" className="mt-6 inline-block rounded-lg border border-qcm-line px-5 py-2.5 text-sm font-semibold text-foreground dark:border-white/15"><T>Back to my books</T></Link>
          </>
        )}
      </div>
    </DashboardShell>
  );
}
