import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, CalendarClock, CheckCircle2, Clock, Eye, FileQuestion, KeyRound, Repeat } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { StartPanel } from "@/components/exams/start-panel";
import { ExamError, ExamNotice } from "@/components/exams/states";
import { getExam } from "@/lib/exam-loader";
import { ATTEMPT_LABEL, PHASE_LABEL, formatDuration, formatWhen } from "@/lib/exam-format";
import { toTwenty } from "@/lib/score-format";
import { isUuid } from "@/lib/leaderboard-types";
import { requireUser } from "@/lib/supabase/auth";

import { T } from "@/components/i18n/lang-provider";
export const metadata: Metadata = { title: "Exam — Bimaristan" };
export const dynamic = "force-dynamic";

const card = "hairline rounded-card border bg-card p-5 shadow-card sm:p-6";

export default async function ExamDetailPage({ params }: { params: Promise<{ examId: string }> }) {
  const { examId } = await params;
  const user = await requireUser();
  if (user.role === "super_admin" || user.role === "admin") {
    redirect(isUuid(examId) ? `/dashboard/admin/exams/${examId}` : "/dashboard/admin/exams");
  }

  const back = (
    <Link
      href="/dashboard/exams"
      className="mb-4 inline-flex items-center gap-1.5 text-sm text-qcm-muted hover:text-primary dark:text-muted-foreground"
    >
      <ArrowLeft className="size-4" aria-hidden /> <T>All exams</T>
    </Link>
  );

  if (!isUuid(examId) || user.role !== "student") {
    return (
      <DashboardShell title="Exam Blancs" subtitle="Timed exam simulations">
        {back}
        <ExamNotice title="We couldn't find this exam." action={{ href: "/dashboard/exams", label: "See my exams" }} />
      </DashboardShell>
    );
  }

  const res = await getExam(examId);
  const exam = res.ok && res.status === "ok" ? res.exam : null;

  return (
    <DashboardShell title="Exam Blancs" subtitle="Timed exam simulations">
      {back}
      {!res.ok ? (
        <ExamError what="this exam" />
      ) : res.status === "not_onboarded" ? (
        <ExamNotice title="Complete your academic profile first" action={{ href: "/onboarding", label: "Complete my profile" }} />
      ) : res.status === "not_found" ? (
        <ExamNotice title="We couldn't find this exam." action={{ href: "/dashboard/exams", label: "See my exams" }}>
          <T>It may have been removed, or it isn&apos;t open to your group.</T>
        </ExamNotice>
      ) : exam ? (
        (() => {
          const e = exam;
          const finished = e.attempts.filter((a) => a.status !== "in_progress");
          return (
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
              <div className="space-y-5">
                <section className={card}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h2 className="text-xl font-medium text-ink dark:text-foreground"><T>{e.title}</T></h2>
                    <span className="rounded-full bg-tint px-2.5 py-1 text-xs font-medium text-primary">
                      <T>{PHASE_LABEL[e.phase]}</T>
                    </span>
                  </div>
                  {e.description ? (
                    <p className="mt-2 whitespace-pre-wrap text-sm text-qcm-muted dark:text-muted-foreground"><T>{e.description}</T></p>
                  ) : null}

                  <dl className="mt-5 grid gap-3 sm:grid-cols-2">
                    <div className="flex items-start gap-2.5">
                      <Clock className="mt-0.5 size-4 text-primary" aria-hidden />
                      <div>
                        <dt className="text-xs text-qcm-muted dark:text-muted-foreground"><T>Duration</T></dt>
                        <dd className="text-sm font-medium text-ink dark:text-foreground"><T>{formatDuration(e.durationMinutes)}</T></dd>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <FileQuestion className="mt-0.5 size-4 text-primary" aria-hidden />
                      <div>
                        <dt className="text-xs text-qcm-muted dark:text-muted-foreground"><T>Questions</T></dt>
                        <dd className="text-sm font-medium text-ink dark:text-foreground">{e.questionCount}</dd>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <CalendarClock className="mt-0.5 size-4 text-primary" aria-hidden />
                      <div>
                        <dt className="text-xs text-qcm-muted dark:text-muted-foreground"><T>Available</T></dt>
                        <dd className="text-sm font-medium text-ink dark:text-foreground">
                          {e.startsAt || e.endsAt
                            ? `${e.startsAt ? formatWhen(e.startsAt) : "Now"} → ${e.endsAt ? formatWhen(e.endsAt) : "no end"}`
                            : <T>{"Any time"}</T>}
                        </dd>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <Repeat className="mt-0.5 size-4 text-primary" aria-hidden />
                      <div>
                        <dt className="text-xs text-qcm-muted dark:text-muted-foreground"><T>Attempts</T></dt>
                        <dd className="text-sm font-medium text-ink dark:text-foreground">
                          {e.attemptsUsed} <T>of </T>{e.maxAttempts} <T>used</T>
                        </dd>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <Eye className="mt-0.5 size-4 text-primary" aria-hidden />
                      <div>
                        <dt className="text-xs text-qcm-muted dark:text-muted-foreground"><T>Results</T></dt>
                        <dd className="text-sm font-medium text-ink dark:text-foreground">
                          {e.resultsRelease === "immediately" ? <T>{"Shown right after you submit"}</T> : <T>{"Shown after the exam closes"}</T>}
                          {e.allowReview ? <T>{" · with correction"}</T> : <T>{" · score only"}</T>}
                        </dd>
                      </div>
                    </div>
                    {e.hasPassword ? (
                      <div className="flex items-start gap-2.5">
                        <KeyRound className="mt-0.5 size-4 text-primary" aria-hidden />
                        <div>
                          <dt className="text-xs text-qcm-muted dark:text-muted-foreground"><T>Password</T></dt>
                          <dd className="text-sm font-medium text-ink dark:text-foreground"><T>Required to start</T></dd>
                        </div>
                      </div>
                    ) : null}
                  </dl>
                </section>

                <section className={card}>
                  <h3 className="text-base font-medium text-ink dark:text-foreground"><T>Instructions</T></h3>
                  {e.instructions ? (
                    <p className="mt-2 whitespace-pre-wrap text-sm text-ink dark:text-foreground"><T>{e.instructions}</T></p>
                  ) : null}
                  <ul className="mt-3 space-y-2 text-sm text-qcm-muted dark:text-muted-foreground">
                    {[
                      `You have ${formatDuration(e.durationMinutes)} from the moment you press Start. The clock runs on our server and can't be paused or reset.`,
                      "Your answers are saved automatically as you go. If you refresh or lose your connection, you can come back and continue.",
                      "When the time ends, your exam is handed in automatically with the answers saved so far.",
                      "Answers are not shown while you take the exam.",
                    ].map((t) => (
                      <li key={t} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                        <span><T>{t}</T></span>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>

              <div className="space-y-5">
                <section className={card}>
                  <h3 className="mb-3 text-base font-medium text-ink dark:text-foreground">
                    {e.activeAttemptId ? <T>{"Your exam is running"}</T> : <T>{"Ready?"}</T>}
                  </h3>
                  <StartPanel
                    examId={e.id}
                    hasPassword={e.hasPassword}
                    activeAttemptId={e.activeAttemptId}
                    durationMinutes={e.durationMinutes}
                    canStart={e.canStart}
                  />
                  {!e.activeAttemptId && !e.canStart ? (
                    <p className="text-sm text-qcm-muted dark:text-muted-foreground">
                      {e.phase === "upcoming"
                        ? `This exam opens on ${formatWhen(e.startsAt)}.`
                        : e.attemptsUsed >= e.maxAttempts
                          ? <T>{"You have used all your attempts. Ask your admin if you need another one."}</T>
                          : e.phase === "ended"
                            ? <T>{"The time to start this exam has passed."}</T>
                            : <T>{"This exam is closed."}</T>}
                    </p>
                  ) : null}
                </section>

                {finished.length > 0 ? (
                  <section className={card}>
                    <h3 className="mb-3 text-base font-medium text-ink dark:text-foreground"><T>Your attempts</T></h3>
                    <ul className="divide-y divide-qcm-line/60 dark:divide-white/10">
                      {finished.map((a) => (
                        <li key={a.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                          <div className="min-w-0">
                            <p className="font-medium text-ink dark:text-foreground"><T>Attempt </T>{a.attemptNo}</p>
                            <p className="text-xs text-qcm-muted dark:text-muted-foreground">
                              <T>{formatWhen(a.submittedAt ?? a.startedAt)}</T> · <T>{ATTEMPT_LABEL[a.status]}</T>
                            </p>
                          </div>
                          <Link href={`/dashboard/exams/result/${a.id}`} className="shrink-0 font-medium text-primary hover:underline">
                            {a.released && a.score != null ? `${toTwenty(a.score)} / 20` : <T>{"Result"}</T>}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}
              </div>
            </div>
          );
        })()
      ) : null}
    </DashboardShell>
  );
}
