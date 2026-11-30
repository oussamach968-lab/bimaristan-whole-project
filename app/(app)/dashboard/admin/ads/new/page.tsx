import type { Metadata } from "next";
import Link from "next/link";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { AdForm } from "../ad-form";

export const metadata: Metadata = { title: "New ad — Bimaristan" };

export default async function NewAdPage() {
  await requireRole(["admin", "super_admin"]);
  return (
    <DashboardShell title="New ad">
      <Link href="/dashboard/admin/ads" className="mb-4 inline-block text-sm font-medium text-qcm-blue">← Ads</Link>
      <div className="max-w-3xl"><AdForm /></div>
    </DashboardShell>
  );
}
