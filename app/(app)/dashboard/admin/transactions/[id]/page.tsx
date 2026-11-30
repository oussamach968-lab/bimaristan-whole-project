import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { MethodBadge, when } from "@/components/dashboard/admin/money-bits";
import { requireRole } from "@/lib/supabase/auth";
import { getTransaction, type Person } from "@/lib/admin-transactions";
import { eventLabel } from "@/lib/payment-events";
import { UUID_RE, formatDZ, prettyRip } from "@/lib/manual-payments";

export const metadata: Metadata = { title: "Payment details — Bimaristan Admin" };
export const dynamic = "force-dynamic";

function Row({ label, children, testId }: { label: string; children: React.ReactNode; testId?: string }) {
  return (
    <div className="grid grid-cols-1 gap-0.5 border-b border-qcm-line py-3 last:border-0 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4 dark:border-white/10" data-testid={testId}>
      <dt className="text-xs font-medium uppercase tracking-wide text-qcm-muted dark:text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-sm text-foreground">{children}</dd>
    </div>
  );
}

const ROLE: Record<string, string> = { super_admin: "Super admin", admin: "Admin", instructor: "Instructor", mod: "Moderator" };

function PersonLine({ p }: { p: Person | null }) {
  if (!p) return <>—</>;
  return (
    <>
      <span className="font-semibold">{p.name}</span>
      {p.role && ROLE[p.role] ? <span className="text-qcm-muted dark:text-muted-foreground"> · {ROLE[p.role]}</span> : null}
      {p.email ? <span className="block text-xs text-qcm-muted dark:text-muted-foreground">{p.email}</span> : null}
    </>
  );
}

export default async function TransactionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(["super_admin"]);
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const t = await getTransaction(id);
  if (!t) notFound();
  const m = t.manual;
  const isRip = m ? /^\d{20}$/.test(m.account) : false;

  return (
    <DashboardShell title="Payment details" subtitle={t.title}>
      <div className="mx-auto max-w-3xl">
        <Link href="/dashboard/admin/transactions" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-qcm-blue">
          <ArrowLeft className="size-4" /> All payments
        </Link>

        <div className="rounded-2xl border border-qcm-line bg-card p-5 dark:border-white/10">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-3xl font-bold text-foreground" data-testid="tx-amount">{formatDZ(t.amount)}</p>
            <MethodBadge method={t.method} />
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200">Confirmed</span>
          </div>
          <p className="mt-1 text-sm text-qcm-muted dark:text-muted-foreground">{eventLabel(t.kind, t.title)}</p>

          <dl className="mt-4">
            <Row label="Student" testId="tx-student">
              <PersonLine p={t.student} />
              {t.student?.phone ? <span className="block text-xs text-qcm-muted dark:text-muted-foreground">{t.student.phone}</span> : null}
              {t.student ? (
                <Link href={`/dashboard/admin/students/${t.student.id}`} className="mt-1 inline-block text-xs font-semibold text-qcm-blue underline">Open student</Link>
              ) : null}
            </Row>
            <Row label="Confirmed on">{when(t.createdAt)}</Row>
            <Row label="Money goes to" testId="tx-payee">
              {t.payee ? (
                <>
                  <PersonLine p={t.payee} />
                  {t.payee.role === "instructor" ? (
                    <Link href={`/dashboard/admin/instructors/${t.payee.id}`} className="mt-1 inline-block text-xs font-semibold text-qcm-blue underline">Open instructor</Link>
                  ) : null}
                </>
              ) : (
                "The platform"
              )}
            </Row>
            {t.facultyName ? <Row label="Faculty">{t.facultyName}</Row> : null}
            {t.packCourses.length > 0 ? <Row label="Courses in the pack">{t.packCourses.join(", ")}</Row> : null}
            {m ? (
              <>
                <Row label="Sent to account" testId="tx-account">
                  {m.holder} · <span className="font-mono">{isRip ? prettyRip(m.account) : m.account}</span>
                </Row>
                <Row label="Payment started">{when(m.startedAt)}</Row>
                <Row label="Proof sent">{when(m.proofAt)}</Row>
                <Row label="Checked & accepted by" testId="tx-reviewer">
                  <PersonLine p={t.reviewer} />
                  <span className="block text-xs text-qcm-muted dark:text-muted-foreground">{when(m.reviewedAt)}</span>
                </Row>
              </>
            ) : t.reviewer ? (
              <Row label="Activated by" testId="tx-reviewer"><PersonLine p={t.reviewer} /></Row>
            ) : (
              <Row label="Checked by">
                {t.method === "wallet" ? "Automatic (paid from the student's wallet)" : "Automatic (confirmed by SlickPay)"}
              </Row>
            )}
          </dl>
        </div>

        {m?.proofUrl ? (
          <div className="mt-4 rounded-2xl border border-qcm-line bg-card p-4 dark:border-white/10">
            <p className="mb-2 text-sm font-semibold text-foreground">Proof of payment</p>
            <a href={m.proofUrl} target="_blank" rel="noopener noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.proofUrl} alt="Proof of payment sent by the student" className="max-h-[480px] w-auto max-w-full rounded-lg border border-qcm-line dark:border-white/10" data-testid="tx-proof" />
            </a>
          </div>
        ) : null}
      </div>
    </DashboardShell>
  );
}
