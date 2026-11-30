import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, XCircle } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireUser } from "@/lib/supabase/auth";
import { verifyPackPayment } from "../pack-actions";

import { T } from "@/components/i18n/lang-provider";
export const metadata: Metadata = { title: "Pack — Bimaristan" };

export default async function PackCompletePage({
  searchParams,
}: {
  searchParams: Promise<{ pack?: string }>;
}) {
  await requireUser();
  const { pack } = await searchParams;
  const result = pack
    ? await verifyPackPayment(pack)
    : ({ ok: false, error: "Missing reference." } as const);

  const success = result.ok;

  return (
    <DashboardShell title="Pack">
      <div className="mx-auto max-w-md rounded-2xl border border-qcm-line bg-card p-8 text-center dark:border-white/10">
        {success ? (
          <>
            <CheckCircle2 className="mx-auto size-14 text-qcm-teal" />
            <h2 className="mt-5 text-xl font-semibold text-foreground"><T>Pack unlocked!</T></h2>
            <p className="mt-2 text-qcm-muted dark:text-foreground/70">
              <T>Payment confirmed. All courses in this pack are now in your library.</T>
            </p>
            <Link
              href="/dashboard/courses"
              className="mt-6 inline-block rounded-lg bg-qcm-blue px-6 py-3 text-sm font-medium text-white hover:bg-qcm-blue/90"
            >
              <T>Go to my courses</T>
            </Link>
          </>
        ) : (
          <>
            <XCircle className="mx-auto size-14 text-destructive" />
            <h2 className="mt-5 text-xl font-semibold text-foreground"><T>Payment not confirmed</T></h2>
            <p className="mt-2 text-qcm-muted dark:text-foreground/70">
              {"error" in result ? result.error : <T>{"Something went wrong."}</T>}
            </p>
            <Link
              href="/dashboard/explore"
              className="mt-6 inline-block rounded-lg bg-qcm-blue px-6 py-3 text-sm font-medium text-white"
            >
              <T>Back to Explore</T>
            </Link>
          </>
        )}
      </div>
    </DashboardShell>
  );
}
