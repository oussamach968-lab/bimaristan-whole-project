import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, CheckCircle2, CircleDot, CircleSlash, Hourglass, Timer, XCircle } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ReviewList } from "@/components/exams/review-list";
import { ExamError, ExamNotice } from "@/components/exams/states";
import { getExam, getExamResult } from "@/lib/exam-loader";
import { formatElapsed, toTwenty } from "@/lib/score-format";
import { formatWhen } from "@/lib/exam-format";
import { isUuid } from "@/lib/leaderboard-types";
import { requireUser } from "@/lib/supabase/auth";

import { T } from "@/components/i18n/lang-provider";
export const metadata: Metadata = { title: "Exam result — Bimaristan" };
export const dynamic = "force-dynamic";

export default async function ExamResultPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const { attemptId } = await params;
  const user = await requireUser();
  if (user.role !== "student" || !isUuid(attemptId)) redirect("/dashboard/exams");

  const res = await getExamResult(attemptId);

  const back = (
    <Link
      href="/dashboard/exams"
      className="mb-4 inline-flex items-center gap-1.5 text-sm text-qcm-muted hover:text-primary dark:text-muted-foreground"
    >
      <ArrowLeft className="size-4" aria-hidden /> <T>All exams</T>
    </Link>
  );

  if (res.ok && res.data.status === "in_progress") redirect(`/dashboard/exams/attempt/${attemptId}`);
  const data = res.ok ? res.data : null;
  const pending = data && data.status === "pending" ? data : null;
  const done = data && data.status === "ok" ? data : null;

  // Time spent: from the moment the student started to the moment the exam was handed in.
  let timeTaken: number | null = null;
  if (done) {
    const ex = await getExam(done.examId);
    if (ex.ok && ex.status === "ok") {
      const a = ex.exam.attempts.find((x) => x.id === attemptId);
      if (a?.submittedAt) {
        const secs = Math.round((new Date(a.submittedAt).getTime() - new Date(a.startedAt).getTime()) / 1000);
        if (Number.isFinite(secs) && secs >= 0) timeTaken = secs;
      }
    }
  }

  return (
    <DashboardShell title="Exam Blancs" subtitle="Result">
      {back}
      {!res.ok ? (
        <ExamError what="your result" />
      ) : data?.status === "not_found" ? (
        <ExamNotice title="We couldn't find this result." action={{ href: "/dashboard/exams", label: "See my exams" }} />
      ) : pending ? (
        <section className="hairline mx-auto max-w-xl rounded-card border bg-card p-8 text-center shadow-card">
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-tint text-primary">
            <Hourglass className="size-7" aria-hidden />
          </span>
          <h2 className="mt-4 text-xl font-medium text-ink dark:text-foreground"><T>Your exam is handed in</T></h2>
          <p className="mt-1 text-sm text-qcm-muted dark:text-muted-foreground">
            <T>{pending.title}</T> <T>· attempt </T>{pending.attemptNo}
            <T>{pending.submittedAt ? ` · ${formatWhen(pending.submittedAt)}` : ""}</T>
          </p>
          <p className="mt-4 text-sm text-ink dark:text-foreground">
            <T>Results are shown after the exam closes for everyone</T>
            <T>{pending.endsAt ? ` (after ${formatWhen(pending.endsAt)})` : ""}</T><T>. Come back then to see your score
            and correction.</T>
          </p>
          <Link
            href="/dashboard/exams"
            className="mt-6 inline-flex h-10 items-center rounded-btn bg-primary px-5 text-sm font-medium text-white hover:opacity-90"
          >
            <T>Back to my exams</T>
          </Link>
        </section>
      ) : done ? (
        (() => {
          const r = done;
          const tone = r.score >= 50 ? "text-positive" : "text-qcm-danger";
          return (
            <div className="space-y-5">
              <section className="hairline rounded-card border bg-card p-6 shadow-card sm:p-8">
                <p className="text-sm text-qcm-muted dark:text-muted-foreground">
                  <T>{r.title}</T> <T>· attempt </T>{r.attemptNo}
                  <T>{r.submittedAt ? ` · ${formatWhen(r.submittedAt)}` : ""}</T>
                </p>
                {r.attemptStatus === "expired" ? (
                  <p className="mt-2 rounded-card bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                    <T>Time ran out, so your exam was handed in automatically with the answers saved at that moment.</T>
                  </p>
                ) : null}
                <div className="mt-4 flex flex-wrap items-end gap-x-8 gap-y-4">
                  <p>
                    <span data-testid="exam-score-twenty" className={`text-5xl font-semibold tabular-nums ${tone}`}><T>{toTwenty(r.score)}</T></span>
                    <span className="ml-1 text-xl text-qcm-muted dark:text-muted-foreground">/ 20</span>
                  </p>
                  <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                    <li className="inline-flex items-center gap-1.5 text-ink dark:text-foreground">
                      <CheckCircle2 className="size-4 text-positive" aria-hidden /> {r.correctCount} <T>fully correct</T>
                    </li>
                    {r.partialCount != null ? (
                      <li className="inline-flex items-center gap-1.5 text-ink dark:text-foreground">
                        <CircleDot className="size-4 text-amber-600 dark:text-amber-400" aria-hidden /> {r.partialCount} <T>partially correct</T>
                      </li>
                    ) : null}
                    <li className="inline-flex items-center gap-1.5 text-ink dark:text-foreground">
                      <XCircle className="size-4 text-qcm-danger" aria-hidden />{" "}
                      <T>{r.partialCount != null ? `${r.incorrectCount} wrong` : `${r.incorrectCount} not fully correct`}</T>
                    </li>
                    <li className="inline-flex items-center gap-1.5 text-ink dark:text-foreground">
                      <CircleSlash className="size-4 text-qcm-muted dark:text-muted-foreground" aria-hidden /> {r.unansweredCount} <T>unanswered</T>
                    </li>
                    {timeTaken !== null ? (
                      <li data-testid="exam-time-taken" className="inline-flex items-center gap-1.5 text-ink dark:text-foreground">
                        <Timer className="size-4 text-qcm-muted dark:text-muted-foreground" aria-hidden /> <T>Time taken: </T><strong className="tabular-nums"><T>{formatElapsed(timeTaken)}</T></strong>
                      </li>
                    ) : null}
                  </ul>
                </div>
                <p className="mt-4 text-xs text-qcm-muted dark:text-muted-foreground">
                  {r.partialCount != null
                    ? <T>{"A fully correct question scores 100%. A partially correct one (only right options, but not all of them) scores the share of right options you found. One wrong option makes the whole question 0."}</T>
                    : <T>{"Each question scores the right options you picked minus the wrong ones, out of the right options. A question never scores below 0."}</T>}
                </p>
              </section>

              {r.review ? (
                <ReviewList review={r.review} />
              ) : (
                <ExamNotice title="Correction isn't available for this exam">
                  <T>The teacher chose to show the score only.</T>
                </ExamNotice>
              )}
            </div>
          );
        })()
      ) : null}
    </DashboardShell>
  );
}
