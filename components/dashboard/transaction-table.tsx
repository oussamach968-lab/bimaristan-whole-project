"use client";

import { CreditCard } from "lucide-react";

import type { WalletTxn } from "@/lib/wallet";

import { T } from "@/components/i18n/lang-provider";
const TYPE_LABEL: Record<string, string> = {
  card_redeem: "Card redemption",
  deposit: "Deposit",
  course_purchase: "Course purchase",
  subscription_payment: "Subscription",
  refund: "Refund",
  adjustment: "Adjustment",
};

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
function fmtAmount(n: number): string {
  const sign = n > 0 ? "+" : n < 0 ? "−" : "";
  return `${sign}${Math.abs(n).toLocaleString()} DZD`;
}

export function TransactionTable({ rows }: { rows: WalletTxn[] }) {
  if (rows.length === 0) {
    return (
      <section className="hairline rounded-card border bg-card p-8 text-center shadow-card">
        <p className="text-ink/70 dark:text-foreground/70"><T>No transactions yet.</T></p>
      </section>
    );
  }

  return (
    <section className="hairline overflow-hidden rounded-card border bg-card shadow-card">
      {/* Table (desktop) */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-surface text-ink/70 dark:bg-background dark:text-foreground/70">
            <tr>
              <th className="px-8 py-2.5 font-medium"><T>Description</T></th>
              <th className="px-4 py-2.5 font-medium"><T>Date</T></th>
              <th className="px-4 py-2.5 font-medium"><T>Balance after</T></th>
              <th className="px-8 py-2.5 text-right font-medium"><T>Amount</T></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id} className="border-t border-black/10 font-medium text-ink dark:border-white/10 dark:text-foreground">
                <td className="px-8 py-5">
                  <span className="flex items-center gap-2.5">
                    <span className="flex size-[22px] items-center justify-center rounded-full bg-chip">
                      <CreditCard className="size-3.5 text-primary" strokeWidth={2} aria-hidden />
                    </span>
                    <T>{t.description || TYPE_LABEL[t.type] || t.type}</T>
                  </span>
                </td>
                <td className="px-4 py-5"><T>{fmtDate(t.createdAt)}</T></td>
                <td className="px-4 py-5"><T>{t.balanceAfter.toLocaleString()}</T> <T>DZD</T></td>
                <td className={`px-8 py-5 text-right font-semibold ${t.amount < 0 ? "text-destructive" : "text-positive"}`}>
                  <T>{fmtAmount(t.amount)}</T>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Stacked cards (mobile) */}
      <ul className="divide-y divide-black/10 md:hidden dark:divide-white/10">
        {rows.map((t) => (
          <li key={t.id} className="flex items-center gap-3 px-6 py-4">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-chip">
              <CreditCard className="size-4 text-primary" strokeWidth={2} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink dark:text-foreground">
                <T>{t.description || TYPE_LABEL[t.type] || t.type}</T>
              </p>
              <p className="text-xs text-ink/70 dark:text-foreground/70"><T>{fmtDate(t.createdAt)}</T></p>
            </div>
            <span className={`shrink-0 text-sm font-semibold ${t.amount < 0 ? "text-destructive" : "text-positive"}`}>
              <T>{fmtAmount(t.amount)}</T>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
