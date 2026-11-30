import Link from "next/link";
import { Lock } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";

import { T } from "@/components/i18n/lang-provider";
/** Full page shown instead of the flashcards when the student has no active subscription. */
export function FlashcardsLocked({ title = "Flashcards" }: { title?: string }) {
  return (
    <DashboardShell title={title}>
      <div
        data-testid="flashcards-locked"
        className="mx-auto max-w-md rounded-2xl border border-qcm-line bg-card p-8 text-center dark:border-white/10"
      >
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-qcm-blue/10 text-qcm-blue">
          <Lock className="size-7" aria-hidden />
        </div>
        <h2 className="mt-5 text-xl font-semibold text-foreground"><T>You don&apos;t have an active subscription</T></h2>
        <p className="mt-2 text-qcm-muted dark:text-foreground/70">
          <T>Please buy a subscription to use flashcards.</T>
        </p>
        <Link
          href="/dashboard/subscribe"
          className="mt-6 inline-block rounded-lg bg-qcm-blue px-6 py-3 text-sm font-medium text-white hover:bg-qcm-blue/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <T>View subscription plans</T>
        </Link>
      </div>
    </DashboardShell>
  );
}
