import type { Metadata } from "next";
import Link from "next/link";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { CalcForm } from "../calc-form";

export const metadata: Metadata = { title: "New exam calculator — Bimaristan" };

export default async function NewCalcPage() {
  await requireRole(["admin", "super_admin"]);
  return (
    <DashboardShell title="New exam calculator">
      <Link href="/dashboard/admin/exam-calculators" className="mb-4 inline-block text-sm font-medium text-qcm-blue">← Exam calculators</Link>
      <div className="max-w-3xl"><CalcForm /></div>
    </DashboardShell>
  );
}
