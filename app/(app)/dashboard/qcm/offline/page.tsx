import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { OfflineQcmManager } from "@/components/qcm-offline/offline-manager";
import { requireUser } from "@/lib/supabase/auth";

export const metadata: Metadata = { title: "Offline MCQs — Bimaristan" };

/** Choose which MCQs to keep on the phone. */
export default async function OfflineQcmPage() {
  await requireUser();
  return (
    <DashboardShell title="QCM" subtitle="Offline MCQs">
      <OfflineQcmManager />
    </DashboardShell>
  );
}
