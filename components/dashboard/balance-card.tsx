"use client";

import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

import { T, useT } from "@/components/i18n/lang-provider";
/** #131B2E balance card, wired to the real wallet balance. */
export function BalanceCard({
  balance,
  currency = "DZD",
}: {
  balance: number;
  currency?: string;
}) {
  const tUi = useT();
  const router = useRouter();
  return (
    <section
      aria-label={tUi("Wallet balance")}
      className="flex min-h-[300px] flex-col sm:min-h-[405px] rounded-card bg-dark-card p-7 sm:p-10"
    >
      <span className="inline-flex h-[22px] w-fit items-center rounded-pill border border-primary bg-primary/25 px-4 text-xs font-bold text-white">
        <T>Current Balance</T>
      </span>

      <p className="mt-10 flex items-baseline gap-3">
        <span className="text-[44px] font-bold leading-none text-white sm:text-[64px]">
          <T>{balance.toLocaleString()}</T>
        </span>
        <span className="text-2xl font-normal text-white sm:text-[32px]"><T>{currency}</T></span>
      </p>

      <div className="mt-auto flex flex-wrap items-end justify-between gap-x-4 gap-y-3 pt-8">
        <button
          type="button"
          onClick={() => router.refresh()}
          className="inline-flex items-center gap-2.5 text-base font-normal text-white transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:text-xl"
        >
          <RefreshCw className="size-6" strokeWidth={1.75} aria-hidden />
          <T>Refresh Balance</T>
        </button>
        <span className="text-2xl font-bold tracking-tight text-white sm:text-[40px]"><T>BIMARISTAN</T></span>
      </div>
    </section>
  );
}
