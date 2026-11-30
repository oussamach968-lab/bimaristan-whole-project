"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { AlertTriangle, Info, RefreshCw, Trophy } from "lucide-react";

import { T } from "@/components/i18n/lang-provider";
function Frame({
  tone,
  icon,
  title,
  children,
  role,
}: {
  tone: "info" | "danger";
  icon: React.ReactNode;
  title: string;
  children?: React.ReactNode;
  role?: "alert" | "status";
}) {
  return (
    <section
      role={role}
      className="hairline flex flex-wrap items-center gap-4 rounded-card border bg-card p-5 shadow-card sm:p-6"
    >
      <span
        className={
          tone === "danger"
            ? "flex size-11 shrink-0 items-center justify-center rounded-full bg-qcm-danger/10 text-qcm-danger"
            : "flex size-11 shrink-0 items-center justify-center rounded-full bg-tint text-primary"
        }
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-ink dark:text-foreground"><T>{title}</T></p>
        {children ? (
          <div className="mt-0.5 text-sm text-qcm-muted dark:text-muted-foreground">{children}</div>
        ) : null}
      </div>
    </section>
  );
}

export function LeaderboardError() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <section
      role="alert"
      className="hairline flex flex-wrap items-center gap-4 rounded-card border bg-card p-5 shadow-card sm:p-6"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-qcm-danger/10 text-qcm-danger">
        <AlertTriangle className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-ink dark:text-foreground"><T>We couldn&apos;t load the leaderboard.</T></p>
        <p className="mt-0.5 text-sm text-qcm-muted dark:text-muted-foreground">
          <T>Your answers and points are safe. Please try again in a moment.</T>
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
    </section>
  );
}

export function LeaderboardNotice({
  title,
  children,
  action,
}: {
  title: string;
  children?: React.ReactNode;
  action?: { href: string; label: string };
}) {
  return (
    <Frame tone="info" icon={<Info className="size-5" aria-hidden />} title={title} role="status">
      {children}
      {action ? (
        <Link
          href={action.href}
          className="mt-3 inline-flex h-10 items-center rounded-btn bg-primary px-4 text-sm font-medium text-white hover:opacity-90"
        >
          <T>{action.label}</T>
        </Link>
      ) : null}
    </Frame>
  );
}

export function LeaderboardEmpty({ periodLabel }: { periodLabel: string }) {
  return (
    <section className="hairline flex flex-col items-center rounded-card border bg-card px-6 py-10 text-center shadow-card">
      <span className="flex size-12 items-center justify-center rounded-full bg-tint">
        <Trophy className="size-6 text-primary" aria-hidden />
      </span>
      <p className="mt-4 font-medium text-ink dark:text-foreground">
        <T>Nobody has scored in </T><T>{periodLabel}</T> <T>yet</T>
      </p>
      <p className="mt-1 max-w-md text-sm text-qcm-muted dark:text-muted-foreground">
        <T>Be the first: answer questions from your own year and get them fully correct to take the top spot.</T>
      </p>
      <Link
        href="/dashboard/qcm"
        className="mt-5 inline-flex h-10 items-center rounded-btn bg-primary px-4 text-sm font-medium text-white hover:opacity-90"
      >
        <T>Start practising</T>
      </Link>
    </section>
  );
}

export function HistoryEmpty() {
  return (
    <section className="hairline flex flex-col items-center rounded-card border bg-card px-6 py-10 text-center shadow-card">
      <span className="flex size-12 items-center justify-center rounded-full bg-tint">
        <Trophy className="size-6 text-primary" aria-hidden />
      </span>
      <p className="mt-4 font-medium text-ink dark:text-foreground"><T>No finished periods yet</T></p>
      <p className="mt-1 max-w-md text-sm text-qcm-muted dark:text-muted-foreground">
        <T>Winners are recorded when a month or an academic year ends and the results are finalized.
        Earlier winners can&apos;t be rebuilt reliably, so this list starts with the first finalized period.</T>
      </p>
    </section>
  );
}
