import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, Clock, FileQuestion, KeyRound, Pencil, Plus, Users } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ExamError } from "@/components/exams/states";
import { getAcademicGroups, getAdminExamList } from "@/lib/exam-loader";
import { STATUS_LABEL, formatDuration, formatWhen } from "@/lib/exam-format";
import type { ExamStatus } from "@/lib/exam-types";
import { requireRole } from "@/lib/supabase/auth";
import { staffFaculties } from "@/lib/staff-scope";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Exam Blancs — Bimaristan Admin" };
export const dynamic = "force-dynamic";

const TONE: Record<ExamStatus, string> = {
  draft: "bg-tint text-qcm-muted dark:text-muted-foreground",
  published: "bg-positive/10 text-positive-deep dark:text-positive",
  closed: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200",
  archived: "bg-tint text-qcm-muted dark:text-muted-foreground",
};

export default async function AdminExamsPage() {
  const me = await requireRole(["super_admin", "admin", "mod"]);
  const scope = await staffFaculties(me);
  const [exams, groups] = await Promise.all([getAdminExamList(), getAcademicGroups(scope)]);
  const groupName = new Map((groups ?? []).map((g) => [g.id, g.label]));

  return (
    <DashboardShell title="Exam Blancs" subtitle="Admin controls">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-2xl text-sm text-qcm-muted dark:text-muted-foreground">
            Build timed exams from your question bank, choose which groups can take them, and read the results.
            Ordinary QCM practice is not affected.
            {scope !== "all" ? " You see and manage the exams of your faculty only." : ""}
          </p>
          <Link
            href="/dashboard/admin/exams/new"
            className="inline-flex h-10 items-center gap-2 rounded-btn bg-primary px-4 text-sm font-medium text-white hover:opacity-90"
          >
            <Plus className="size-4" aria-hidden /> New exam
          </Link>
        </div>

        {scope !== "all" && scope.length === 0 ? (
          <p className="rounded-card border border-dashed border-qcm-line p-8 text-center text-sm text-qcm-muted dark:border-white/15 dark:text-muted-foreground" data-testid="exams-no-faculty">
            You are not responsible for a faculty yet. The super admin can add you on the &quot;Faculty responsibles&quot; page; then you can make that faculty&apos;s exam blancs here.
          </p>
        ) : exams === null ? (
          <>
            <ExamError what="the exams" />
            <p className="text-sm text-qcm-muted dark:text-muted-foreground">If you have not run migrations 0035 and 0036 in Supabase yet, run them first.</p>
          </>
        ) : exams.length === 0 ? (
          <p className="rounded-card border border-dashed border-qcm-line p-8 text-center text-sm text-qcm-muted dark:border-white/15 dark:text-muted-foreground">
            No exams yet. Create your first one.
          </p>
        ) : (
          <ul className="grid gap-4 lg:grid-cols-2">
            {exams.map((e) => (
              <li key={e.id} className="hairline rounded-card border bg-card p-5 shadow-card">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="min-w-0 text-base font-medium text-ink dark:text-foreground">{e.title}</h2>
                  <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-medium", TONE[e.status])}>
                    {STATUS_LABEL[e.status]}
                  </span>
                </div>
                <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-qcm-muted dark:text-muted-foreground">
                  <li className="inline-flex items-center gap-1.5"><Clock className="size-4" aria-hidden /> {formatDuration(e.durationMinutes)}</li>
                  <li className="inline-flex items-center gap-1.5">
                    <FileQuestion className="size-4" aria-hidden /> {e.questionCount} {e.selectionMode === "random" ? "drawn at random" : "questions"}
                  </li>
                  <li className="inline-flex items-center gap-1.5"><Users className="size-4" aria-hidden /> {e.participants} student{e.participants === 1 ? "" : "s"} · {e.attempts} attempt{e.attempts === 1 ? "" : "s"}</li>
                  {e.hasPassword ? <li className="inline-flex items-center gap-1.5"><KeyRound className="size-4" aria-hidden /> Password</li> : null}
                </ul>
                <p className="mt-2 text-sm text-qcm-muted dark:text-muted-foreground">
                  {e.groupIds.length === 0
                    ? "No group chosen yet"
                    : e.groupIds.map((id) => groupName.get(id) ?? "Unknown group").join(" · ")}
                </p>
                {e.startsAt || e.endsAt ? (
                  <p className="mt-1 text-xs text-qcm-muted dark:text-muted-foreground">
                    {e.startsAt ? formatWhen(e.startsAt) : "Now"} → {e.endsAt ? formatWhen(e.endsAt) : "no end"}
                  </p>
                ) : null}
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link href={`/dashboard/admin/exams/${e.id}`} className="inline-flex h-9 items-center gap-1.5 rounded-btn bg-primary px-3 text-sm font-medium text-white hover:opacity-90">
                    <Pencil className="size-4" aria-hidden /> Manage
                  </Link>
                  <Link href={`/dashboard/admin/exams/${e.id}/results`} className="inline-flex h-9 items-center gap-1.5 rounded-btn border border-qcm-line px-3 text-sm font-medium text-ink hover:bg-tint dark:border-white/15 dark:text-foreground">
                    <BarChart3 className="size-4" aria-hidden /> Results
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </DashboardShell>
  );
}
