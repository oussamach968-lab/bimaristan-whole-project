import type { Metadata } from "next";
import Link from "next/link";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { METHOD_LABEL, formatDZ, getAccount, methodsOf } from "@/lib/manual-payments";
import { loadReview } from "@/lib/manual-payments-review";
import { ReviewCard } from "./review-card";

export const metadata: Metadata = { title: "Payments to review — Bimaristan" };
export const dynamic = "force-dynamic";

export default async function PaymentsReviewPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireRole(["super_admin", "admin", "instructor"]);
  const { tab } = await searchParams;
  const showHistory = tab === "history";
  const [{ waiting, history }, account] = await Promise.all([loadReview(me), getAccount(me.id)]);
  const hasAccount = methodsOf(account).length > 0;

  const scope =
    me.role === "super_admin"
      ? "All payments"
      : me.role === "instructor"
        ? "Payments for your courses"
        : "Course payments to you, and MCQ subscription payments of your faculties";

  return (
    <DashboardShell title="Payments to review" subtitle={scope}>
      <div className="mx-auto max-w-3xl">
        {!hasAccount && (
          <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200" data-testid="no-account-banner">
            You haven&apos;t added your BaridiMob / CCP account yet, so students can&apos;t pay you this way.{" "}
            <Link href="/dashboard/payments/account" className="font-semibold underline">Add it now</Link>.
          </p>
        )}

        <div className="mb-4 flex items-center gap-2 text-sm">
          <Link href="/dashboard/payments/review" data-testid="tab-waiting" className={`rounded-full px-4 py-1.5 font-semibold ${!showHistory ? "bg-qcm-blue text-white" : "bg-black/5 text-foreground dark:bg-white/10"}`}>
            Waiting ({waiting.length})
          </Link>
          <Link href="/dashboard/payments/review?tab=history" data-testid="tab-history" className={`rounded-full px-4 py-1.5 font-semibold ${showHistory ? "bg-qcm-blue text-white" : "bg-black/5 text-foreground dark:bg-white/10"}`}>
            History
          </Link>
          <Link href="/dashboard/payments/account" className="ml-auto text-xs font-medium text-qcm-blue underline">My payment account</Link>
        </div>

        {!showHistory ? (
          waiting.length === 0 ? (
            <p className="rounded-xl border border-dashed border-qcm-line p-8 text-center text-sm text-qcm-muted dark:border-white/15 dark:text-muted-foreground" data-testid="nothing-waiting">
              No payment is waiting. You&apos;re all caught up.
            </p>
          ) : (
            <ul className="flex flex-col gap-3" data-testid="waiting-list">
              {waiting.map((p) => (
                <ReviewCard
                  key={p.id}
                  d={{
                    id: p.id,
                    title: p.title,
                    amount: formatDZ(p.amount),
                    method: METHOD_LABEL[p.method],
                    studentName: p.studentName,
                    studentPhone: p.studentPhone,
                    facultyName: p.facultyName,
                    payeeName: p.payeeName,
                    submittedAt: p.proof_submitted_at,
                    proofUrl: p.proofUrl,
                  }}
                />
              ))}
            </ul>
          )
        ) : history.length === 0 ? (
          <p className="rounded-xl border border-dashed border-qcm-line p-8 text-center text-sm text-qcm-muted dark:border-white/15 dark:text-muted-foreground">Nothing here yet.</p>
        ) : (
          <ul className="flex flex-col gap-2" data-testid="history-list">
            {history.map((p) => (
              <li key={p.id} className="rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10" data-testid="history-row">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words font-medium text-foreground">{p.title}</p>
                    <p className="text-sm text-qcm-muted dark:text-muted-foreground">
                      {p.studentName} · {formatDZ(p.amount)} · {METHOD_LABEL[p.method]}
                    </p>
                    <p className="mt-1 text-xs text-qcm-muted dark:text-muted-foreground">
                      {p.status === "approved" ? "Accepted" : "Rejected"} by {p.reviewerName ?? "—"}
                      {p.reviewed_at ? ` on ${new Date(p.reviewed_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : ""}
                      {p.reject_reason ? ` · ${p.reject_reason}` : ""}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${p.status === "approved" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300" : "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300"}`}>
                    {p.status === "approved" ? "Paid" : "Rejected"}
                  </span>
                </div>
                {p.proofUrl && (
                  <a href={p.proofUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs font-medium text-qcm-blue underline">View proof</a>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </DashboardShell>
  );
}
