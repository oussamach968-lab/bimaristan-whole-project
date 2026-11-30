import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { getAccount, methodsOf } from "@/lib/manual-payments";
import { CourseForm } from "../course-form";

export const metadata: Metadata = { title: "New Course — Bimaristan" };

export default async function NewCoursePage() {
  const me = await requireRole(["instructor", "super_admin", "admin"]);
  const hasAccount = methodsOf(await getAccount(me.id)).length > 0;
  return (
    <DashboardShell title="Create Course" subtitle="Instructor">
      <div className="mx-auto max-w-2xl">
        <CourseForm hasPaymentAccount={hasAccount} />
      </div>
    </DashboardShell>
  );
}
