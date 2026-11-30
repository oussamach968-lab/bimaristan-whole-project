import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { MethodBadge, MethodTotals, when } from "@/components/dashboard/admin/money-bits";
import { requireRole } from "@/lib/supabase/auth";
import { getInstructor } from "@/lib/admin-transactions";
import { payoutSummary } from "@/lib/payouts";
import { createAdminClient } from "@/lib/supabase/server";
import { PayoutsPanel } from "@/components/dashboard/admin/payouts-panel";
import { UUID_RE, formatDZ, prettyRip } from "@/lib/manual-payments";
import { EVENT_KIND_LABEL, eventLabel, EVENT_METHOD_LABEL, type EventMethod } from "@/lib/payment-events";

export const metadata: Metadata = { title: "Instructor — Bimaristan Admin" };
export const dynamic = "force-dynamic";

const WAY_LABEL: Record<string, string> = { slickpay: "SlickPay", manual: "BaridiMob / CCP", wallet: "Wallet" };
const METHODS: EventMethod[] = ["wallet", "slickpay", "baridimob", "ccp"];

export default async function InstructorDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(["super_admin"]);
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const d = await getInstructor(id);
  if (!d) notFound();
  const pay = await payoutSummary(id);
  const proofPaths = pay.settlements.map((s) => s.proofPath).filter(Boolean) as string[];
  const signed = new Map<string, string>();
  if (proofPaths.length) {
    const { data } = await createAdminClient().storage.from("settlement-proofs").createSignedUrls(proofPaths, 60 * 30);
    for (const x of data ?? []) if (x.path && x.signedUrl) signed.set(x.path, x.signedUrl);
  }

  return (
    <DashboardShell title={d.person.name} subtitle="Instructor">
      <div className="mx-auto max-w-5xl">
        <Link href="/dashboard/admin/instructors" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-qcm-blue">
          <ArrowLeft className="size-4" /> All instructors
        </Link>

        <section className="grid gap-3 md:grid-cols-2">
          <div className="rounded-2xl border border-qcm-line bg-card p-5 dark:border-white/10" data-testid="instructor-profile">
            <p className="text-lg font-semibold text-foreground">{d.person.name}</p>
            <p className="text-sm text-qcm-muted dark:text-muted-foreground">{d.person.email}</p>
            {d.person.phone ? <p className="text-sm text-qcm-muted dark:text-muted-foreground">{d.person.phone}</p> : null}
            <p className="mt-2 text-xs text-qcm-muted dark:text-muted-foreground">
              Joined {when(d.joinedAt)} · status {d.status ?? "—"}
            </p>
            <p className="mt-3 text-sm text-foreground">
              {d.courses} course{d.courses === 1 ? "" : "s"} ({d.publishedCourses} published) · {d.students} active student{d.students === 1 ? "" : "s"}
            </p>
            {d.waitingPayments > 0 && (
              <p className="mt-2 text-sm font-semibold text-red-700 dark:text-red-300">
                {d.waitingPayments} BaridiMob / CCP payment{d.waitingPayments === 1 ? "" : "s"} waiting for his check
              </p>
            )}
          </div>
          <div className="rounded-2xl border border-qcm-line bg-card p-5 dark:border-white/10" data-testid="instructor-account">
            <p className="text-sm font-semibold text-foreground">BaridiMob / CCP account</p>
            {d.account ? (
              <dl className="mt-2 space-y-1 text-sm">
                <div><dt className="inline text-qcm-muted dark:text-muted-foreground">Holder: </dt><dd className="inline text-foreground">{d.account.holder}</dd></div>
                {d.account.rip ? <div><dt className="inline text-qcm-muted dark:text-muted-foreground">RIP: </dt><dd className="inline break-all font-mono text-foreground">{prettyRip(d.account.rip)}</dd></div> : null}
                {d.account.ccp ? <div><dt className="inline text-qcm-muted dark:text-muted-foreground">CCP: </dt><dd className="inline font-mono text-foreground">{d.account.ccp}</dd></div> : null}
              </dl>
            ) : (
              <p className="mt-2 text-sm text-amber-800 dark:text-amber-200">Not added yet: students can&apos;t pay him by BaridiMob / CCP.</p>
            )}
            <Link href="/dashboard/admin/users" className="mt-3 inline-block text-xs font-semibold text-qcm-blue underline">Edit in Users</Link>
          </div>
        </section>

        <h2 className="mb-3 mt-8 text-lg font-semibold text-foreground">Earnings</h2>
        <MethodTotals totals={d.earnings} label="Earned" />
        {d.packEarnings.count > 0 && (
          <p className="mt-2 text-xs text-qcm-muted dark:text-muted-foreground">
            Includes {formatDZ(d.packEarnings.amount)} from {d.packEarnings.count} pack sale{d.packEarnings.count === 1 ? "" : "s"}.
          </p>
        )}

        <div className="mt-8">
          <PayoutsPanel
            instructorId={id}
            name={d.person.name}
            summary={{
              percent: pay.percent,
              collectedByInstructor: pay.collectedByInstructor,
              collectedByPlatform: pay.collectedByPlatform,
              instructorOwes: pay.instructorOwes,
              platformOwes: pay.platformOwes,
              paidToPlatform: pay.paidToPlatform,
              paidToInstructor: pay.paidToInstructor,
              net: pay.net,
            }}
            settlements={pay.settlements.map((s) => ({
              id: s.id,
              direction: s.direction,
              amount: s.amount,
              status: s.status,
              note: s.note,
              requestedAt: s.requestedAt,
              sentReference: s.sentReference,
              proofUrl: s.proofPath ? signed.get(s.proofPath) ?? null : null,
              sentAt: s.sentAt,
              confirmedAt: s.confirmedAt,
            }))}
          />
        </div>

        <h2 className="mb-3 mt-8 text-lg font-semibold text-foreground">Courses</h2>
        {d.courseList.length === 0 ? (
          <p className="text-sm text-qcm-muted dark:text-muted-foreground">No course yet.</p>
        ) : (
          <ul className="flex flex-col gap-2" data-testid="instructor-courses">
            {d.courseList.map((c) => (
              <li key={c.id} className="rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10" data-testid="instructor-course">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">{c.title}</p>
                    <p className="text-xs text-qcm-muted dark:text-muted-foreground">
                      {c.status} · {c.students} student{c.students === 1 ? "" : "s"} · pays by {c.ways.map((w) => WAY_LABEL[w] ?? w).join(", ") || "—"}
                    </p>
                  </div>
                  <p className="shrink-0 font-bold text-foreground">{formatDZ(c.earnings.amount)}</p>
                </div>
                <p className="mt-1 text-xs text-qcm-muted dark:text-muted-foreground">
                  {METHODS.filter((m) => c.earnings.byMethod[m].count > 0)
                    .map((m) => `${EVENT_METHOD_LABEL[m]} ${formatDZ(c.earnings.byMethod[m].amount)} (${c.earnings.byMethod[m].count})`)
                    .join(" · ") || "No sales yet"}
                </p>
              </li>
            ))}
          </ul>
        )}

        <div className="mb-3 mt-8 flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-foreground">Latest payments</h2>
          {d.recent.length > 0 && <span className="text-xs text-qcm-muted dark:text-muted-foreground">last {d.recent.length}</span>}
        </div>
        {d.recent.length === 0 ? (
          <p className="text-sm text-qcm-muted dark:text-muted-foreground">No payment yet.</p>
        ) : (
          <ul className="flex flex-col gap-2" data-testid="instructor-payments-list">
            {d.recent.map((t) => (
              <li key={t.id}>
                <Link href={`/dashboard/admin/transactions/${t.id}`} className="flex items-center gap-3 rounded-xl border border-qcm-line bg-card p-3 hover:border-qcm-blue dark:border-white/10">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">{t.student?.name ?? "Student"}</p>
                    <p className="truncate text-xs text-qcm-muted dark:text-muted-foreground">{eventLabel(t.kind, t.title)} · {when(t.createdAt)}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-sm font-bold text-foreground">{formatDZ(t.amount)}</span>
                    <MethodBadge method={t.method} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </DashboardShell>
  );
}
