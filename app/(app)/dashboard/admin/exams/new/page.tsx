import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ExamForm } from "@/components/exams/admin/exam-form";
import { ExamError } from "@/components/exams/states";
import { getAcademicGroups } from "@/lib/exam-loader";
import { requireRole } from "@/lib/supabase/auth";
import { staffFaculties } from "@/lib/staff-scope";

export const metadata: Metadata = { title: "New exam — Bimaristan Admin" };
export const dynamic = "force-dynamic";

export default async function NewExamPage() {
  const me = await requireRole(["super_admin", "admin", "mod"]);
  const scope = await staffFaculties(me);
  const groups = await getAcademicGroups(scope);
  return (
    <DashboardShell title="Exam Blancs" subtitle="New exam">
      <Link href="/dashboard/admin/exams" className="mb-4 inline-flex items-center gap-1.5 text-sm text-qcm-muted hover:text-primary dark:text-muted-foreground">
        <ArrowLeft className="size-4" aria-hidden /> All exams
      </Link>
      {scope !== "all" && scope.length === 0 ? (
        <p className="rounded-card border border-dashed border-qcm-line p-8 text-center text-sm text-qcm-muted dark:border-white/15" data-testid="exams-no-faculty">
          You are not responsible for a faculty yet, so you can&apos;t create exam blancs.
        </p>
      ) : groups === null ? <ExamError what="the academic groups" /> : <ExamForm groups={groups} initial={null} />}
      <p className="mt-4 text-sm text-qcm-muted dark:text-muted-foreground">
        The exam is created as a draft. Students can&apos;t see it until you publish it.
      </p>
    </DashboardShell>
  );
}
