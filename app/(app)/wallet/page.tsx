import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { BalanceCard } from "@/components/dashboard/balance-card";
import { RedeemCard } from "@/components/dashboard/redeem-card";
import { TransactionTable } from "@/components/dashboard/transaction-table";
import { requireUser } from "@/lib/supabase/auth";
import { getWallet, getTransactions } from "@/lib/wallet";

import { T } from "@/components/i18n/lang-provider";
export const metadata: Metadata = {
  title: "My Wallet — Bimaristan",
};

export default async function WalletPage() {
  const user = await requireUser();
  const [wallet, txns] = await Promise.all([
    getWallet(user.id),
    getTransactions(user.id),
  ]);

  return (
    <DashboardShell title="My wallet">
      <div>
        <h2 className="text-2xl font-semibold text-ink dark:text-foreground sm:text-price">
          <T>Your Bimaristan wallet</T>
        </h2>
        <p className="mt-2 text-lg font-light text-ink dark:text-foreground sm:text-xl">
          <T>Manage your credits and redeem Bimaristan access cards.</T>
        </p>
      </div>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,737fr)_minmax(0,302fr)]">
        <BalanceCard balance={wallet.balance} currency={wallet.currency} />
        <RedeemCard />
      </div>

      <div className="mt-8">
        <TransactionTable rows={txns} />
      </div>
    </DashboardShell>
  );
}
