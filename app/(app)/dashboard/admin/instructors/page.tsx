import type { Metadata } from "next";
import Link from "next/link";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { MethodTotals } from "@/components/dashboard/admin/money-bits";
import { requireRole } from "@/lib/supabase/auth";
import { listInstructors, type Totals } from "@/lib/admin-transactions";
import { payoutSummary } from "@/lib/payouts";
import { formatDZ } from "@/lib/manual-payments";
import { EVENT_METHOD_LABEL, type EventMethod } from "@/lib/payment-events";

export const metadata: Metadata = { title: "Instructors — Bimaristan Admin" };
export const dynamic = "force-dynamic";

const METHODS: EventMethod[] = ["wallet", "slickpay", "baridimob", "ccp"];

export default async function InstructorsPage() {
  await requireRole(["super_admin"]);
  const list = await listInstructors();
  list.sort((a, b) => b.earnings.amount - a.earnings.amount);
  const balances = new Map(
    await Promise.all(list.map(async (i) => [i.person.id, await payoutSummary(i.person.id)] as const))
  );

  const all: Totals = {
    count: 0,
    amount: 0,
    byMethod: { wallet: { count: 0, amount: 0 }, slickpay: { count: 0, amount: 0 }, baridimob: { count: 0, amount: 0 }, ccp: { count: 0, amount: 0 } },
  };
  for (const i of list) {
    all.count += i.earnings.count;
    all.amount += i.earnings.amount;
    for (const m of METHODS) {
      all.byMethod[m].count += i.earnings.byMethod[m].count;
      all.byMethod[m].amount += i.earnings.byMethod[m].amount;
    }
  }

  return (
    <DashboardShell title="Instructors" subtitle="Profiles, courses and earnings">
      <div className="mx-auto max-w-5xl">
        <Link href="/dashboard/admin/transactions" className="mb-4 inline-block text-sm font-semibold text-qcm-blue underline">All payments</Link>
        <MethodTotals totals={all} label="Earned by all instructors" />

        {list.length === 0 ? (
          <p className="mt-6 rounded-xl border border-dashed border-qcm-line p-8 text-center text-sm text-qcm-muted dark:border-white/15 dark:text-muted-foreground">
            No instructor yet.
          </p>
        ) : (
          <ul className="mt-6 grid gap-3 md:grid-cols-2" data-testid="instructor-list">
            {list.map((i) => {
              const used = METHODS.filter((m) => i.earnings.byMethod[m].count > 0);
              return (
                <li key={i.person.id}>
                  <Link
                    href={`/dashboard/admin/instructors/${i.person.id}`}
                    data-testid="instructor-card"
                    className="block rounded-xl border border-qcm-line bg-card p-4 transition-colors hover:border-qcm-blue dark:border-white/10"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-foreground">{i.person.name}</p>
                        <p className="truncate text-xs text-qcm-muted dark:text-muted-foreground">{i.person.email}</p>
                      </div>
                      <p className="shrink-0 text-lg font-bold text-foreground" data-testid="instructor-earned">{formatDZ(i.earnings.amount)}</p>
                    </div>
                    <p className="mt-2 text-sm text-qcm-muted dark:text-muted-foreground">
                      {i.courses} course{i.courses === 1 ? "" : "s"} ({i.publishedCourses} published) · {i.students} student{i.students === 1 ? "" : "s"} · {i.earnings.count} sale{i.earnings.count === 1 ? "" : "s"}
                    </p>
                    <p className="mt-1 text-xs text-qcm-muted dark:text-muted-foreground" data-testid="instructor-sources">
                      {used.length ? used.map((m) => `${EVENT_METHOD_LABEL[m]} ${formatDZ(i.earnings.byMethod[m].amount)}`).join(" · ") : "No sales yet"}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs">
                      {!i.hasAccount && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-900 dark:bg-amber-500/15 dark:text-amber-200">No BaridiMob / CCP account</span>
                      )}
                      {i.waitingPayments > 0 && (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-800 dark:bg-red-500/15 dark:text-red-200">
                          {i.waitingPayments} payment{i.waitingPayments === 1 ? "" : "s"} to check
                        </span>
                      )}
                      {(() => {
                        const b = balances.get(i.person.id);
                        if (!b || b.net === 0) return null;
                        return b.net > 0 ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-900 dark:bg-amber-500/15 dark:text-amber-200" data-testid="owes-chip">
                            Owes Bimaristan {formatDZ(b.net)}{b.open ? " · asked" : ""}
                          </span>
                        ) : (
                          <span className="rounded-full bg-blue-100 px-2 py-0.5 font-semibold text-blue-900 dark:bg-blue-500/15 dark:text-blue-200" data-testid="owed-chip">
                            To pay him {formatDZ(-b.net)}
                          </span>
                        );
                      })()}
                      {i.status && i.status !== "active" && (
                        <span className="rounded-full bg-black/5 px-2 py-0.5 font-semibold text-foreground dark:bg-white/10">{i.status}</span>
                      )}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </DashboardShell>
  );
}
