import type { Metadata } from "next";
import Link from "next/link";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { MethodBadge, MethodTotals, when } from "@/components/dashboard/admin/money-bits";
import { requireRole } from "@/lib/supabase/auth";
import { KINDS, METHODS, listTransactions } from "@/lib/admin-transactions";
import { EVENT_KIND_LABEL, eventLabel, EVENT_METHOD_LABEL, type EventKind, type EventMethod } from "@/lib/payment-events";
import { formatDZ } from "@/lib/manual-payments";

export const metadata: Metadata = { title: "Payments — Bimaristan Admin" };
export const dynamic = "force-dynamic";

const PERIODS: { days: number | null; label: string }[] = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 365, label: "12 months" },
  { days: null, label: "All time" },
];

type SP = { method?: string; kind?: string; days?: string; all?: string };

function href(sp: SP, change: Partial<SP>) {
  const next = { ...sp, ...change };
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(next)) if (v) q.set(k, v);
  const s = q.toString();
  return `/dashboard/admin/transactions${s ? `?${s}` : ""}`;
}

function Chip({ to, on, children, testId }: { to: string; on: boolean; children: React.ReactNode; testId?: string }) {
  return (
    <Link
      href={to}
      data-testid={testId}
      className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${on ? "bg-qcm-blue text-white" : "bg-black/5 text-foreground hover:bg-black/10 dark:bg-white/10"}`}
    >
      {children}
    </Link>
  );
}

export default async function TransactionsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireRole(["super_admin"]);
  const sp = await searchParams;
  const method = METHODS.includes(sp.method as EventMethod) ? (sp.method as EventMethod) : null;
  const kind = KINDS.includes(sp.kind as EventKind) ? (sp.kind as EventKind) : null;
  const days = sp.days === "all" ? null : Number(sp.days) > 0 ? Number(sp.days) : 30;
  const limit = sp.all === "1" ? 1000 : 100;
  const { rows, totals, more } = await listTransactions({ method, kind, days, payee: null }, limit);

  return (
    <DashboardShell title="Payments" subtitle="Every confirmed purchase">
      <div className="mx-auto max-w-5xl">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Link href="/dashboard/admin/instructors" className="text-sm font-semibold text-qcm-blue underline">Instructors &amp; earnings</Link>
          <span className="text-qcm-muted dark:text-muted-foreground">·</span>
          <Link href="/dashboard/payments/review" className="text-sm font-semibold text-qcm-blue underline">BaridiMob / CCP to review</Link>
        </div>

        <div className="mb-2 flex gap-2 overflow-x-auto pb-1" data-testid="period-chips">
          {PERIODS.map((p) => (
            <Chip key={p.label} to={href(sp, { days: p.days === null ? "all" : String(p.days), all: undefined })} on={days === p.days}>
              {p.label}
            </Chip>
          ))}
        </div>
        <div className="mb-2 flex gap-2 overflow-x-auto pb-1" data-testid="method-chips">
          <Chip to={href(sp, { method: undefined, all: undefined })} on={!method}>All ways</Chip>
          {METHODS.map((m) => (
            <Chip key={m} to={href(sp, { method: m, all: undefined })} on={method === m} testId={`filter-${m}`}>
              {EVENT_METHOD_LABEL[m]}
            </Chip>
          ))}
        </div>
        <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
          <Chip to={href(sp, { kind: undefined, all: undefined })} on={!kind}>Everything</Chip>
          {KINDS.map((k) => (
            <Chip key={k} to={href(sp, { kind: k, all: undefined })} on={kind === k} testId={`kind-${k}`}>
              {EVENT_KIND_LABEL[k]}s
            </Chip>
          ))}
        </div>

        <MethodTotals totals={totals} />

        {rows.length === 0 ? (
          <p className="mt-6 rounded-xl border border-dashed border-qcm-line p-8 text-center text-sm text-qcm-muted dark:border-white/15 dark:text-muted-foreground" data-testid="no-transactions">
            No confirmed payment for these filters.
          </p>
        ) : (
          <ul className="mt-6 flex flex-col gap-2" data-testid="tx-list">
            {rows.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/dashboard/admin/transactions/${t.id}`}
                  data-testid="tx-row"
                  className="flex flex-col gap-1 rounded-xl border border-qcm-line bg-card p-4 transition-colors hover:border-qcm-blue sm:flex-row sm:items-center sm:gap-4 dark:border-white/10"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-foreground">{t.student?.name ?? "Unknown student"}</p>
                    <p className="truncate text-sm text-qcm-muted dark:text-muted-foreground">
                      {eventLabel(t.kind, t.title)}
                    </p>
                    <p className="truncate text-xs text-qcm-muted dark:text-muted-foreground">
                      {when(t.createdAt)}
                      {t.payee ? ` · to ${t.payee.name}` : " · to the platform"}
                      {t.reviewer ? ` · accepted by ${t.reviewer.name}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 sm:flex-col sm:items-end">
                    <span className="text-base font-bold text-foreground">{formatDZ(t.amount)}</span>
                    <MethodBadge method={t.method} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {more && (
          <Link href={href(sp, { all: "1" })} className="mt-4 inline-block text-sm font-semibold text-qcm-blue underline">
            Show more
          </Link>
        )}
      </div>
    </DashboardShell>
  );
}
