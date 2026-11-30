"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { KeyRound, Loader2, PlayCircle } from "lucide-react";

import { startExam } from "@/app/(app)/dashboard/exams/actions";
import { formatWhen } from "@/lib/exam-format";
import type { StartOutcome } from "@/lib/exam-types";

import { T } from "@/components/i18n/lang-provider";
function message(o: StartOutcome): string | null {
  switch (o.status) {
    case "wrong_password":
      return `Wrong password. ${o.attemptsLeft} ${o.attemptsLeft === 1 ? "try" : "tries"} left.`;
    case "locked": {
      const mins = Math.max(1, Math.ceil(o.retryAfterSeconds / 60));
      return `Too many wrong passwords. Try again in about ${mins} minute${mins === 1 ? "" : "s"}.`;
    }
    case "password_required":
      return "Enter the exam password your teacher gave you.";
    case "not_available":
      return o.reason === "not_open_yet"
        ? `This exam opens on ${formatWhen(o.startsAt)}.`
        : o.reason === "ended"
          ? "The time to start this exam has passed."
          : "This exam is closed.";
    case "no_attempts_left":
      return "You have used all your attempts for this exam.";
    case "no_questions":
      return "This exam has no questions available right now. Please tell your admin.";
    case "not_onboarded":
      return "Complete your academic profile first.";
    case "not_eligible":
      return "This exam isn't open to your group.";
    case "not_found":
      return "We couldn't find this exam.";
    case "error":
      return "We couldn't start the exam. Check your connection and try again.";
    default:
      return null;
  }
}

export function StartPanel({
  examId,
  hasPassword,
  activeAttemptId,
  durationMinutes,
  canStart,
}: {
  examId: string;
  hasPassword: boolean;
  activeAttemptId: string | null;
  durationMinutes: number;
  canStart: boolean;
}) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);

  if (activeAttemptId) {
    return (
      <div className="space-y-2">
        <Link
          href={`/dashboard/exams/attempt/${activeAttemptId}`}
          className="inline-flex h-11 items-center gap-2 rounded-btn bg-primary px-5 text-sm font-medium text-white hover:opacity-90"
        >
          <PlayCircle className="size-4" aria-hidden /> <T>Resume your exam</T>
        </Link>
        <p className="text-sm text-qcm-muted dark:text-muted-foreground">
          <T>Your timer is still running. Resume to continue where you left off.</T>
        </p>
      </div>
    );
  }
  if (!canStart) return null;

  function begin() {
    if (busy) return;
    setError(null);
    setBusy(true);
    startTransition(async () => {
      try {
        const out = await startExam(examId, hasPassword ? password : null);
        if (out.status === "ok") {
          router.push(`/dashboard/exams/attempt/${out.attemptId}`);
          return; // keep the button disabled while navigating
        }
        setError(message(out));
        if (out.status === "not_available" || out.status === "no_attempts_left") router.refresh();
      } catch {
        setError("We couldn't start the exam. Check your connection and try again.");
      }
      setBusy(false);
    });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        begin();
      }}
      className="space-y-3"
    >
      {hasPassword ? (
        <label className="block text-sm">
          <span className="mb-1 flex items-center gap-1.5 text-qcm-muted dark:text-muted-foreground">
            <KeyRound className="size-4" aria-hidden /> <T>Exam password</T>
          </span>
          <input
            type="password"
            autoComplete="off"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            maxLength={100}
            className="h-11 w-full max-w-sm rounded-btn border border-qcm-line bg-card px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:border-white/15 dark:text-foreground"
          />
        </label>
      ) : null}
      <button
        type="submit"
        disabled={busy || pending || (hasPassword && password.trim() === "")}
        className="inline-flex h-11 items-center gap-2 rounded-btn bg-primary px-5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
      >
        {busy || pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <PlayCircle className="size-4" aria-hidden />}
        {busy || pending ? <T>{"Starting…"}</T> : <T>{"Start exam"}</T>}
      </button>
      <p className="text-sm text-qcm-muted dark:text-muted-foreground">
        <T>The </T>{durationMinutes}<T>-minute timer starts as soon as you press Start and can&apos;t be paused.</T>
      </p>
      {error ? (
        <p role="alert" className="text-sm text-qcm-danger">
          <T>{error}</T>
        </p>
      ) : null}
    </form>
  );
}
