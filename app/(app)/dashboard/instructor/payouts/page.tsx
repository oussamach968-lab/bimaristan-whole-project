import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { formatDZ } from "@/lib/manual-payments";
import { payoutSummary } from "@/lib/payouts";
import { SentForm } from "./sent-form";

export const metadata: Metadata = { title: "My payouts — Bimaristan" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = {
  requested: "Asked by Bimaristan",
  sent: "You sent it, waiting for confirmation",
  confirmed: "Done",
  cancelled: "Cancelled",
};

function day(iso: string | null) {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + 3_600_000);
  return `${d.getUTCDate()}/${d.getUTCMonth() + 1}/${d.getUTCFullYear()}`;
}

export default async function InstructorPayoutsPage() {
  const me = await requireRole(["instructor"]);
  const s = await payoutSummary(me.id);
  const open = s.open;

  return (
    <DashboardShell title="My payouts" subtitle="Your share and Bimaristan's commission">
      <div className="mx-auto max-w-3xl space-y-5">
        <Link href="/dashboard/instructor" className="inline-flex items-center gap-1 text-sm font-medium text-qcm-blue">
          <ArrowLeft className="size-4" /> Instructor dashboard
        </Link>

        <section className="rounded-2xl border border-qcm-line bg-card p-5 dark:border-white/10" data-testid="my-payouts">
          <p className="text-sm text-qcm-muted dark:text-muted-foreground">
            Bimaristan&apos;s commission on your sales: <strong className="text-foreground" data-testid="my-percent">{s.percent}%</strong>
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-black/[0.03] p-3 text-sm dark:bg-white/5">
              <p className="font-semibold text-foreground">You received directly (BaridiMob / CCP)</p>
              <p className="mt-1 text-qcm-muted dark:text-muted-foreground">
                {formatDZ(s.collectedByInstructor)} → Bimaristan&apos;s share {formatDZ(s.instructorOwes)}
              </p>
              <p className="text-xs text-qcm-muted dark:text-muted-foreground">You already sent {formatDZ(s.paidToPlatform)}</p>
            </div>
            <div className="rounded-xl bg-black/[0.03] p-3 text-sm dark:bg-white/5">
              <p className="font-semibold text-foreground">Bimaristan received (wallet / card)</p>
              <p className="mt-1 text-qcm-muted dark:text-muted-foreground">
                {formatDZ(s.collectedByPlatform)} → your share {formatDZ(s.platformOwes)}
              </p>
              <p className="text-xs text-qcm-muted dark:text-muted-foreground">Already paid to you {formatDZ(s.paidToInstructor)}</p>
            </div>
          </div>
          <p
            data-testid="my-net"
            className={`mt-4 rounded-xl px-4 py-3 text-base font-semibold ${s.net > 0 ? "bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-100" : s.net < 0 ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-100" : "bg-black/[0.03] text-foreground dark:bg-white/5"}`}
          >
            {s.net > 0 ? `You owe Bimaristan ${formatDZ(s.net)}` : s.net < 0 ? `Bimaristan owes you ${formatDZ(-s.net)}` : "All settled."}
          </p>
        </section>

        {open && (
          <section className="rounded-2xl border-2 border-amber-300 bg-card p-5 dark:border-amber-500/40" data-testid="payout-request">
            <h2 className="text-lg font-semibold text-foreground">Bimaristan asks you to send {formatDZ(open.amount)}</h2>
            {open.note ? <p className="mt-1 text-sm text-qcm-muted dark:text-muted-foreground">“{open.note}”</p> : null}
            <p className="mt-3 text-sm text-foreground">
              Send it to <strong>{open.payToHolder}</strong>
              <span className="mt-1 block break-words font-mono text-sm" data-testid="pay-to">{open.payToAccount}</span>
            </p>
            {open.status === "requested" ? (
              <SentForm id={open.id} />
            ) : (
              <p className="mt-3 rounded-lg bg-black/[0.03] px-3 py-2 text-sm text-foreground dark:bg-white/5" data-testid="sent-waiting">
                You sent it on {day(open.sentAt)}. Bimaristan will confirm when it arrives.
              </p>
            )}
          </section>
        )}

        {s.settlements.length > 0 && (
          <section className="rounded-2xl border border-qcm-line bg-card p-5 dark:border-white/10">
            <h2 className="text-base font-semibold text-foreground">History</h2>
            <ul className="mt-2 divide-y divide-qcm-line text-sm dark:divide-white/10">
              {s.settlements.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="text-foreground">
                    {x.direction === "to_platform" ? "You → Bimaristan" : "Bimaristan → you"} · <strong>{formatDZ(x.amount)}</strong>
                  </span>
                  <span className="text-xs text-qcm-muted dark:text-muted-foreground">
                    {STATUS[x.status]} · {day(x.confirmedAt ?? x.sentAt ?? x.requestedAt)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </DashboardShell>
  );
}
