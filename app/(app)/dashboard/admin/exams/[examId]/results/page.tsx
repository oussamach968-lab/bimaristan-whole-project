import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ResultsTable } from "@/components/exams/admin/results-table";
import { ExamError } from "@/components/exams/states";
import { getAdminResults } from "@/lib/exam-loader";
import { STATUS_LABEL } from "@/lib/exam-format";
import { isUuid } from "@/lib/leaderboard-types";
import { requireRole } from "@/lib/supabase/auth";

export const metadata: Metadata = { title: "Exam results — Bimaristan Admin" };
export const dynamic = "force-dynamic";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="hairline rounded-card border bg-card p-4 shadow-card">
      <p className="text-xs text-qcm-muted dark:text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-ink dark:text-foreground">{value}</p>
    </div>
  );
}

export default async function ExamResultsPage({ params }: { params: Promise<{ examId: string }> }) {
  await requireRole(["super_admin", "admin", "mod"]);
  const { examId } = await params;
  if (!isUuid(examId)) notFound();

  const res = await getAdminResults(examId);
  if (res === "not_found") notFound();

  const pct = (n: number | null) => (n == null ? "—" : `${n}%`);

  return (
    <DashboardShell title="Exam Blancs" subtitle="Results">
      <Link href={`/dashboard/admin/exams/${examId}`} className="mb-4 inline-flex items-center gap-1.5 text-sm text-qcm-muted hover:text-primary dark:text-muted-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Back to the exam
      </Link>
      {res === null ? (
        <ExamError what="the results" />
      ) : (
        <div className="space-y-5">
          <div>
            <h2 className="text-xl font-medium text-ink dark:text-foreground">{res.exam.title}</h2>
            <p className="text-sm text-qcm-muted dark:text-muted-foreground">
              {STATUS_LABEL[res.exam.status]} · {res.exam.durationMinutes} min · {res.exam.maxAttempts} attempt
              {res.exam.maxAttempts === 1 ? "" : "s"} per student
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Eligible students (profile complete)" value={String(res.stats.eligibleStudents)} />
            <Stat label="Started" value={`${res.stats.participants}`} />
            <Stat label="Finished · running" value={`${res.stats.finished} · ${res.stats.inProgress}`} />
            <Stat label="Average score" value={pct(res.stats.avgScore)} />
            <Stat label="Lowest" value={pct(res.stats.minScore)} />
            <Stat label="Highest" value={pct(res.stats.maxScore)} />
          </div>
          <ResultsTable examId={examId} title={res.exam.title} rows={res.rows} />
        </div>
      )}
    </DashboardShell>
  );
}
