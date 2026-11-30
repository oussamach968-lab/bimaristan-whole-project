import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { SetupButton } from "./setup-button";

export const metadata: Metadata = { title: "SlickPay Setup — Bimaristan" };

export default async function SlickPaySetupPage() {
  await requireRole(["super_admin", "admin"]);
  return (
    <DashboardShell title="SlickPay Setup" subtitle="One-time payment setup">
      <div className="mx-auto max-w-xl rounded-xl border border-qcm-line bg-card p-6 dark:border-white/10">
        <h2 className="text-lg font-semibold text-foreground">Find your payment account</h2>
        <p className="mt-2 text-sm text-qcm-muted dark:text-foreground/70">
          SlickPay deposits payments into your bank account. Load your accounts below,
          then copy the account&apos;s UUID into your environment file as
          <code className="mx-1 rounded bg-black/5 px-1 dark:bg-white/10">SLICKPAY_ACCOUNT_UUID</code>.
          (You can skip this if you already have a default account set in SlickPay.)
        </p>
        <div className="mt-5">
          <SetupButton />
        </div>
      </div>
    </DashboardShell>
  );
}
