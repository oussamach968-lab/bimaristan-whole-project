import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BarChart3 } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ExamForm, StatusCard } from "@/components/exams/admin/exam-form";
import { ExamError } from "@/components/exams/states";
import { getAcademicGroups, getAdminExam } from "@/lib/exam-loader";
import { isUuid } from "@/lib/leaderboard-types";
import { requireRole } from "@/lib/supabase/auth";
import { staffFaculties } from "@/lib/staff-scope";

export const metadata: Metadata = { title: "Manage exam — Bimaristan Admin" };
export const dynamic = "force-dynamic";

export default async function ManageExamPage({ params }: { params: Promise<{ examId: string }> }) {
  const me = await requireRole(["super_admin", "admin", "mod"]);
  const scope = await staffFaculties(me);
  const { examId } = await params;
  if (!isUuid(examId)) notFound();

  const [detail, groups] = await Promise.all([getAdminExam(examId), getAcademicGroups(scope)]);
  if (detail === "not_found") notFound();

  return (
    <DashboardShell title="Exam Blancs" subtitle="Manage exam">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/dashboard/admin/exams" className="inline-flex items-center gap-1.5 text-sm text-qcm-muted hover:text-primary dark:text-muted-foreground">
          <ArrowLeft className="size-4" aria-hidden /> All exams
        </Link>
        <Link href={`/dashboard/admin/exams/${examId}/results`} className="inline-flex h-9 items-center gap-1.5 rounded-btn border border-qcm-line px-3 text-sm font-medium text-ink hover:bg-tint dark:border-white/15 dark:text-foreground">
          <BarChart3 className="size-4" aria-hidden /> Results
        </Link>
      </div>
      {detail === null || groups === null ? (
        <ExamError what="this exam" />
      ) : (
        <div className="space-y-5">
          <StatusCard examId={examId} status={detail.exam.status} attemptsCount={detail.attemptsCount} />
          <ExamForm groups={groups} initial={detail} />
        </div>
      )}
    </DashboardShell>
  );
}
