import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, BookX, Flame, Medal, Rocket } from "lucide-react";

import { getQcmQuick } from "@/lib/qcm-home-loader";

import { T } from "@/components/i18n/lang-provider";
/** Percentile + streak chips. Streams in on its own so the Start button is never delayed. */
async function QuickChips({ userId }: { userId: string }) {
  let q: Awaited<ReturnType<typeof getQcmQuick>> | null = null;
  try {
    q = await getQcmQuick(userId);
  } catch {
    q = null;
  }
  if (!q) return null;
  return (
    <>
      <div
        className="flex min-w-0 items-center gap-3 rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10"
        data-testid="chip-percentile"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-qcm-blue/10 text-qcm-blue">
          <Medal className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold leading-tight text-foreground"><T>{q.percentileRank}</T></p>
          <p className="text-xs leading-snug text-qcm-muted dark:text-foreground/60"><T>{q.percentileCaption}</T></p>
        </div>
      </div>
      <div
        className="flex min-w-0 items-center gap-3 rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10"
        data-testid="chip-streak"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600">
          <Flame className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold leading-tight text-foreground">
            {q.streakDays} {q.streakDays === 1 ? <T>{"Day"}</T> : <T>{"Days"}</T>}
          </p>
          <p className="truncate text-xs text-qcm-muted dark:text-foreground/60"><T>Daily streak</T></p>
        </div>
      </div>
    </>
  );
}

function ChipSkeleton() {
  return (
    <>
      <div className="h-[74px] animate-pulse rounded-xl border border-qcm-line bg-card dark:border-white/10" />
      <div className="h-[74px] animate-pulse rounded-xl border border-qcm-line bg-card dark:border-white/10" />
    </>
  );
}

/**
 * The practice entry point on the dashboard: start a new session, open the
 * mistakes notebook, and see your rank and streak at a glance.
 */
export function QcmQuickStart({ userId }: { userId: string }) {
  return (
    <section aria-label="Practice" className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="qcm-quick-start">
      <Link
        href="/dashboard/qcm/new"
        data-testid="start-new-session"
        className="group relative flex min-h-[120px] min-w-0 flex-col justify-between overflow-hidden rounded-card bg-qcm-cta p-[18px] font-inter text-white transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-qcm-blue focus-visible:ring-offset-2 sm:col-span-2 lg:col-span-2"
      >
        <Rocket className="absolute -bottom-3 -right-2 size-24 rotate-12 text-white/15" strokeWidth={1.25} aria-hidden />
        <p className="relative max-w-[240px] text-[15px] font-medium"><T>Ready for today&apos;s dose of questions?</T></p>
        <span className="relative mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-white/20 px-4 py-2 text-sm font-bold backdrop-blur-sm">
          <T>Start a new session</T>
          <ArrowRight className="size-3.5" aria-hidden />
        </span>
      </Link>

      <Suspense fallback={<ChipSkeleton />}>
        <QuickChips userId={userId} />
      </Suspense>

      <Link
        href="/dashboard/mistakes"
        data-testid="mistakes-link"
        className="flex min-w-0 items-center gap-4 rounded-xl border border-qcm-line bg-card p-4 transition-colors hover:border-qcm-blue dark:border-white/10 sm:col-span-2 lg:col-span-4"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-qcm-blue/10 text-qcm-blue">
          <BookX className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="font-semibold text-foreground"><T>Mistakes notebook</T></p>
          <p className="text-sm text-qcm-muted dark:text-foreground/60">
            <T>Review the questions you missed, with the correct answer and explanation</T>
          </p>
        </div>
      </Link>
    </section>
  );
}
