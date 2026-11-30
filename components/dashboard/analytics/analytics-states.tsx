"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { AlertTriangle, BarChart3, RefreshCw } from "lucide-react";

import { AnalyticsCard } from "./analytics-card";

import { T, useT } from "@/components/i18n/lang-provider";
/** Shown when the analytics could not be loaded. The rest of the dashboard still works. */
export function AnalyticsError() {
  const tUi = useT();
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <AnalyticsCard role="alert" aria-label={tUi("QCM analytics could not be loaded")}>
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-qcm-danger/10">
          <AlertTriangle className="size-5 text-qcm-danger" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium text-ink dark:text-foreground">
            <T>We couldn&apos;t load your analytics right now.</T>
          </p>
          <p className="mt-0.5 text-sm text-qcm-muted dark:text-muted-foreground">
            <T>Your answers are safe. Please try again in a moment.</T>
          </p>
        </div>
        <button
          type="button"
          onClick={() => start(() => router.refresh())}
          disabled={pending}
          className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-btn bg-primary px-4 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          <RefreshCw className={pending ? "size-4 animate-spin" : "size-4"} aria-hidden />
          {pending ? <T>{"Retrying…"}</T> : <T>{"Retry"}</T>}
        </button>
      </div>
    </AnalyticsCard>
  );
}

/** Shown when the student has not answered any question yet. */
export function AnalyticsEmpty() {
  const tUi = useT();
  return (
    <AnalyticsCard aria-label={tUi("QCM analytics")}>
      <div className="flex flex-col items-center py-6 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-tint">
          <BarChart3 className="size-6 text-primary" aria-hidden />
        </span>
        <p className="mt-4 text-base font-medium text-ink dark:text-foreground">
          <T>No analytics yet</T>
        </p>
        <p className="mt-1 max-w-md text-sm text-qcm-muted dark:text-muted-foreground">
          <T>Answer your first QCM questions and your progress, study days and weak
          modules will show up here.</T>
        </p>
        <Link
          href="/dashboard/qcm/new"
          className="mt-5 inline-flex h-10 items-center whitespace-nowrap rounded-btn bg-primary px-5 text-sm font-medium text-white transition-opacity hover:opacity-90"
        >
          <T>Start a QCM session</T>
        </Link>
      </div>
    </AnalyticsCard>
  );
}
