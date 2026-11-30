import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { DevicesManager } from "./devices-manager";

export const metadata: Metadata = { title: "Devices — Bimaristan Admin" };

export default async function AdminDevicesPage() {
  await requireRole(["super_admin", "admin"]);
  return (
    <DashboardShell title="Devices" subtitle="Free a device slot when a student switches">
      <p className="mb-6 max-w-2xl text-sm text-qcm-muted dark:text-foreground/60">
        Students can be signed in on up to 2 devices. If a student got a new phone or
        computer and is locked out, find them by email and remove an old device to free a slot.
      </p>
      <DevicesManager />
    </DashboardShell>
  );
}
