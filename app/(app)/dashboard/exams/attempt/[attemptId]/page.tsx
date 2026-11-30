import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ExamRunner } from "@/components/exams/exam-runner";
import { ExamError, ExamNotice } from "@/components/exams/states";
import { getAttemptState } from "@/lib/exam-loader";
import { isUuid } from "@/lib/leaderboard-types";
import { requireUser } from "@/lib/supabase/auth";

import { T } from "@/components/i18n/lang-provider";
export const metadata: Metadata = { title: "Exam — Bimaristan" };
export const dynamic = "force-dynamic";

/**
 * The exam itself. Deliberately NOT inside the dashboard shell: no sidebar to
 * wander off with while the clock is running.
 */
export default async function ExamAttemptPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const { attemptId } = await params;
  const user = await requireUser();
  if (user.role !== "student") redirect("/dashboard/exams");
  if (!isUuid(attemptId)) redirect("/dashboard/exams");

  const res = await getAttemptState(attemptId);

  if (!res.ok) {
    return (
      <main className="mx-auto max-w-xl p-6">
        <ExamError what="your exam" />
        <p className="mt-3 text-sm text-qcm-muted dark:text-muted-foreground">
          <T>Your timer keeps running on the server and your saved answers are safe. Press Retry as soon as you&apos;re back online.</T>
        </p>
      </main>
    );
  }
  if (res.data.status === "finished") redirect(`/dashboard/exams/result/${attemptId}`);
  if (res.data.status === "not_found") {
    return (
      <main className="mx-auto max-w-xl p-6">
        <ExamNotice title="We couldn't find this exam attempt." action={{ href: "/dashboard/exams", label: "Back to my exams" }} />
      </main>
    );
  }

  const s = res.data;
  return (
    <ExamRunner
      attemptId={s.attemptId}
      title={s.title}
      remainingSeconds={s.remainingSeconds}
      questions={s.questions}
    />
  );
}
