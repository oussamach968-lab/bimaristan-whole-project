import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, XCircle } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireUser } from "@/lib/supabase/auth";
import { verifySubscription } from "../actions";

import { T } from "@/components/i18n/lang-provider";
export const metadata: Metadata = { title: "Payment — Bimaristan" };

export default async function CompletePage({
  searchParams,
}: {
  searchParams: Promise<{ sub?: string }>;
}) {
  await requireUser();
  const { sub } = await searchParams;

  const result = sub
    ? await verifySubscription(sub)
    : ({ ok: false, status: "error", error: "Missing subscription reference." } as const);

  const success = result.ok;

  return (
    <DashboardShell title="Payment">
      <div className="mx-auto max-w-md rounded-2xl border border-qcm-line bg-card p-8 text-center dark:border-white/10">
        {success ? (
          <>
            <CheckCircle2 className="mx-auto size-14 text-qcm-teal" />
            <h2 className="mt-5 text-xl font-semibold text-foreground">
              <T>You're subscribed!</T>
            </h2>
            <p className="mt-2 text-qcm-muted dark:text-foreground/70">
              <T>Your payment is confirmed and your QCM access is now active.</T>
            </p>
            <Link
              href="/dashboard/qcm"
              className="mt-6 inline-block rounded-lg bg-qcm-blue px-6 py-3 text-sm font-medium text-white hover:bg-qcm-blue/90"
            >
              <T>Start practising</T>
            </Link>
          </>
        ) : (
          <>
            <XCircle className="mx-auto size-14 text-destructive" />
            <h2 className="mt-5 text-xl font-semibold text-foreground">
              <T>Payment not confirmed</T>
            </h2>
            <p className="mt-2 text-qcm-muted dark:text-foreground/70">
              {result.status === "unpaid"
                ? <T>{"We haven't received your payment yet. If you completed it, wait a moment and refresh."}</T>
                : result.error}
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <Link
                href={`/dashboard/subscribe/complete?sub=${sub}`}
                className="rounded-lg border border-qcm-line px-5 py-3 text-sm font-medium text-foreground dark:border-white/15"
              >
                <T>Refresh</T>
              </Link>
              <Link
                href="/dashboard/subscribe"
                className="rounded-lg bg-qcm-blue px-5 py-3 text-sm font-medium text-white"
              >
                <T>Back to plans</T>
              </Link>
            </div>
          </>
        )}
      </div>
    </DashboardShell>
  );
}
