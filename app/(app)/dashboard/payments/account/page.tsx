import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { getAccount } from "@/lib/manual-payments";
import { AccountForm } from "./account-form";

export const metadata: Metadata = { title: "My payment account — Bimaristan" };
export const dynamic = "force-dynamic";

export default async function PaymentAccountPage() {
  const me = await requireRole(["super_admin", "admin", "instructor"]);
  const a = await getAccount(me.id);
  return (
    <DashboardShell title="My payment account" subtitle="Where students send BaridiMob / CCP payments">
      <div className="mx-auto max-w-xl">
        <p className="mb-4 text-sm text-qcm-muted dark:text-muted-foreground">
          {me.role === "instructor"
            ? "Students who pay for your courses by BaridiMob / CCP send the money to this account."
            : "Students who pay for your courses, or for an MCQ subscription of a faculty you are responsible for, send the money to this account."}
        </p>
        <AccountForm defaults={{ holderName: a?.holderName ?? me.full_name ?? "", baridimobRip: a?.baridimobRip ?? "", ccpNumber: a?.ccpNumber ?? "", ccpKey: a?.ccpKey ?? "" }} />
      </div>
    </DashboardShell>
  );
}
