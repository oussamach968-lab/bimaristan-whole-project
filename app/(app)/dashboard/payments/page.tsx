import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireUser } from "@/lib/supabase/auth";
import { METHOD_LABEL, PAYMENT_COLUMNS, adminDb, expireOverdue, formatDZ, type PaymentRow } from "@/lib/manual-payments";

import { T } from "@/components/i18n/lang-provider";
export const metadata: Metadata = { title: "My payments — Bimaristan" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, { label: string; cls: string }> = {
  awaiting_proof: { label: "Send your proof", cls: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" },
  submitted: { label: "Waiting for review", cls: "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300" },
  approved: { label: "Confirmed", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300" },
  rejected: { label: "Not accepted", cls: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300" },
  expired: { label: "Expired", cls: "bg-black/5 text-qcm-muted dark:bg-white/10 dark:text-muted-foreground" },
  cancelled: { label: "Cancelled", cls: "bg-black/5 text-qcm-muted dark:bg-white/10 dark:text-muted-foreground" },
};

export default async function MyPaymentsPage() {
  const user = await requireUser();
  await expireOverdue(user.id);
  const { data } = await adminDb().from("manual_payments").select(PAYMENT_COLUMNS).eq("student_id", user.id).order("created_at", { ascending: false }).limit(50);
  const rows = (data ?? []) as PaymentRow[];

  return (
    <DashboardShell title="My payments" subtitle="BaridiMob / CCP payments">
      <div className="mx-auto max-w-2xl">
        {rows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-qcm-line p-8 text-center text-sm text-qcm-muted dark:border-white/15 dark:text-muted-foreground">
            <T>You have no BaridiMob / CCP payments yet.</T>
          </p>
        ) : (
          <ul className="flex flex-col gap-2" data-testid="my-payments">
            {rows.map((p) => {
              const st = STATUS[p.status] ?? STATUS.expired;
              return (
                <li key={p.id}>
                  <Link href={`/dashboard/payments/${p.id}`} className="flex items-center gap-3 rounded-xl border border-qcm-line bg-card p-4 hover:border-qcm-blue dark:border-white/10">
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-medium text-foreground"><T>{p.title}</T></p>
                      <p className="text-sm text-qcm-muted dark:text-muted-foreground">
                        <T>{formatDZ(p.amount)}</T> · <T>{METHOD_LABEL[p.method]}</T> · <T>{new Date(p.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</T>
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${st.cls}`}><T>{st.label}</T></span>
                    <ChevronRight className="size-5 shrink-0 text-qcm-muted" aria-hidden />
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
