"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { AlertTriangle, Info, RefreshCw } from "lucide-react";

import { T } from "@/components/i18n/lang-provider";
export function ExamError({ what = "the exams" }: { what?: string }) {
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
        <p className="font-medium text-ink dark:text-foreground"><T>We couldn&apos;t load </T><T>{what}</T>.</p>
        <p className="mt-0.5 text-sm text-qcm-muted dark:text-muted-foreground">
          <T>Nothing you did was lost. Check your connection and try again.</T>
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

export function ExamNotice({
  title,
  children,
  action,
}: {
  title: string;
  children?: React.ReactNode;
  action?: { href: string; label: string };
}) {
  return (
    <section
      role="status"
      className="hairline flex flex-wrap items-center gap-4 rounded-card border bg-card p-5 shadow-card sm:p-6"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-tint text-primary">
        <Info className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-ink dark:text-foreground"><T>{title}</T></p>
        {children ? (
          <div className="mt-0.5 text-sm text-qcm-muted dark:text-muted-foreground">{children}</div>
        ) : null}
      </div>
      {action ? (
        <Link
          href={action.href}
          className="inline-flex h-10 shrink-0 items-center whitespace-nowrap rounded-btn bg-primary px-4 text-sm font-medium text-white hover:opacity-90"
        >
          <T>{action.label}</T>
        </Link>
      ) : null}
    </section>
  );
}
