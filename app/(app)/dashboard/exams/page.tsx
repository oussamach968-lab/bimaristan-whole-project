import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarClock, Clock, FileQuestion, KeyRound, Lock } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ExamError, ExamNotice } from "@/components/exams/states";
import { getExamList } from "@/lib/exam-loader";
import { PHASE_LABEL, formatDuration, formatWhen } from "@/lib/exam-format";
import { toTwenty } from "@/lib/score-format";
import type { ExamSummary } from "@/lib/exam-types";
import { requireUser } from "@/lib/supabase/auth";
import { cn } from "@/lib/utils";

import { T } from "@/components/i18n/lang-provider";
export const metadata: Metadata = { title: "Exam Blancs — Bimaristan" };
// Personal data: never cache across users.
export const dynamic = "force-dynamic";

function ExamCard({ exam }: { exam: ExamSummary }) {
  const finished = exam.attempts.filter((a) => a.status !== "in_progress");
  const last = finished[0];
  const href = exam.activeAttemptId
    ? `/dashboard/exams/attempt/${exam.activeAttemptId}`
    : exam.canStart
      ? `/dashboard/exams/${exam.id}`
      : last
        ? `/dashboard/exams/result/${last.id}`
        : `/dashboard/exams/${exam.id}`;
  const cta = exam.activeAttemptId
    ? "Resume"
    : exam.canStart
      ? finished.length > 0
        ? "Retake"
        : "Open"
      : last
        ? "View result"
        : "Details";

  const phaseTone = exam.activeAttemptId
    ? "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200"
    : exam.phase === "open" && (exam.canStart || finished.length === 0)
      ? "bg-positive/10 text-positive-deep dark:text-positive"
      : "bg-tint text-qcm-muted dark:text-muted-foreground";

  return (
    <article className="hairline flex flex-col rounded-card border bg-card p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 text-base font-medium text-ink dark:text-foreground"><T>{exam.title}</T></h3>
        <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-medium", phaseTone)}>
          {exam.activeAttemptId ? <T>{"In progress"}</T> : !exam.canStart && finished.length > 0 ? <T>{"Completed"}</T> : PHASE_LABEL[exam.phase]}
        </span>
      </div>
      {exam.description ? (
        <p className="mt-1.5 line-clamp-2 text-sm text-qcm-muted dark:text-muted-foreground"><T>{exam.description}</T></p>
      ) : null}
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-qcm-muted dark:text-muted-foreground">
        <li className="inline-flex items-center gap-1.5">
          <Clock className="size-4" aria-hidden /> <T>{formatDuration(exam.durationMinutes)}</T>
        </li>
        <li className="inline-flex items-center gap-1.5">
          <FileQuestion className="size-4" aria-hidden /> {exam.questionCount} <T>questions</T>
        </li>
        {exam.hasPassword ? (
          <li className="inline-flex items-center gap-1.5">
            <KeyRound className="size-4" aria-hidden /> <T>Password</T>
          </li>
        ) : null}
      </ul>
      {exam.startsAt || exam.endsAt ? (
        <p className="mt-2 inline-flex items-start gap-1.5 text-sm text-qcm-muted dark:text-muted-foreground">
          <CalendarClock className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            {exam.startsAt ? `From ${formatWhen(exam.startsAt)}` : <T>{"Open"}</T>}
            <T>{exam.endsAt ? ` · until ${formatWhen(exam.endsAt)}` : ""}</T>
          </span>
        </p>
      ) : null}
      {last ? (
        <p className="mt-2 text-sm text-ink dark:text-foreground">
          {last.released && last.score != null ? (
            <>
              <T>Last score: </T><strong><T>{toTwenty(last.score)}</T> / 20</strong>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-qcm-muted dark:text-muted-foreground">
              <Lock className="size-4" aria-hidden /> <T>Result not released yet</T>
            </span>
          )}
        </p>
      ) : null}
      <div className="mt-4 flex items-center justify-between gap-3">
        <span className="text-xs text-qcm-muted dark:text-muted-foreground">
          {exam.attemptsUsed}/{exam.maxAttempts} <T>attempt</T><T>{exam.maxAttempts === 1 ? "" : "s"}</T> <T>used</T>
        </span>
        <Link
          href={href}
          className="inline-flex h-10 items-center rounded-btn bg-primary px-4 text-sm font-medium text-white hover:opacity-90"
        >
          <T>{cta}</T>
        </Link>
      </div>
    </article>
  );
}

function Section({ title, exams }: { title: string; exams: ExamSummary[] }) {
  if (exams.length === 0) return null;
  return (
    <section aria-label={title} className="space-y-3">
      <h2 className="text-sm font-medium uppercase tracking-wide text-qcm-muted dark:text-muted-foreground"><T>{title}</T></h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {exams.map((e) => (
          <ExamCard key={e.id} exam={e} />
        ))}
      </div>
    </section>
  );
}

export default async function ExamsPage() {
  const user = await requireUser();
  if (user.role === "super_admin" || user.role === "admin") redirect("/dashboard/admin/exams");

  const subtitle = "Timed exam simulations";

  if (user.role !== "student") {
    return (
      <DashboardShell title="Exam Blancs" subtitle={subtitle}>
        <ExamNotice title="Exams are for student accounts.">
          <T>Admins can create and manage exams from the admin area.</T>
        </ExamNotice>
      </DashboardShell>
    );
  }

  const res = await getExamList();

  return (
    <DashboardShell title="Exam Blancs" subtitle={subtitle}>
      <div className="space-y-6">
        {!res.ok ? (
          <ExamError />
        ) : res.status === "not_onboarded" ? (
          <ExamNotice
            title="Complete your academic profile to see your exams"
            action={{ href: "/onboarding", label: "Complete my profile" }}
          >
            <T>Exams are set for a specific university and year, so we need to know yours.</T>
          </ExamNotice>
        ) : res.exams.length === 0 ? (
          <ExamNotice title="No exams for your group yet">
            <T>When your teachers publish an exam blanc for your year, it will appear here.</T>
          </ExamNotice>
        ) : (
          <>
            <Section title="In progress" exams={res.exams.filter((e) => e.activeAttemptId)} />
            <Section
              title="Available now"
              exams={res.exams.filter((e) => !e.activeAttemptId && e.canStart)}
            />
            <Section
              title="Coming up"
              exams={res.exams.filter((e) => !e.activeAttemptId && !e.canStart && e.phase === "upcoming")}
            />
            <Section
              title="Past exams"
              exams={res.exams.filter((e) => !e.activeAttemptId && !e.canStart && e.phase !== "upcoming")}
            />
          </>
        )}
      </div>
    </DashboardShell>
  );
}
