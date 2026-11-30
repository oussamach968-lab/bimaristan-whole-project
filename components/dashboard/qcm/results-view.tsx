"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronRight,
  Clock,
  Users,
  X,
} from "lucide-react";

import { cn } from "@/lib/utils";
import {
  categoryBreakdown,
  globalAverage,
  resultsSummary,
  reviewItems,
} from "@/lib/session-data";

/** Circular score gauge (frame 91:1624). */
function ScoreRing({ score }: { score: number }) {
  const r = 86;
  const c = 2 * Math.PI * r;
  const offset = c - (score / 100) * c;
  return (
    <div className="relative size-48">
      <svg viewBox="0 0 192 192" className="size-full -rotate-90">
        <circle
          cx="96"
          cy="96"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="12"
          className="text-[#eae7e9] dark:text-white/10"
        />
        <circle
          cx="96"
          cy="96"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className="text-[#545f73] dark:text-primary"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-5xl font-semibold tracking-tight text-[#1b1b1d] dark:text-foreground">
          {score}%
        </span>
        <span className="text-xs font-semibold tracking-wide text-[#45464d] dark:text-foreground/60">
          Score
        </span>
      </div>
    </div>
  );
}

export function ResultsView() {
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | "incorrect">("all");

  const visible =
    filter === "all" ? reviewItems : reviewItems.filter((q) => !q.correct);

  return (
    <div className="flex flex-col gap-12 font-geist">
      {/* Score hero */}
      <section className="relative overflow-hidden rounded-2xl border border-qcm-line bg-card p-8 sm:p-12 dark:border-white/10">
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="flex flex-col items-start justify-center gap-2">
            <span className="rounded-full bg-[#d5e0f8] px-4 py-1 text-sm font-medium text-[#586377] dark:bg-primary/20 dark:text-foreground">
              {resultsSummary.badge}
            </span>
            <h1 className="mt-2 text-5xl font-semibold tracking-tight text-foreground">
              {resultsSummary.title}
            </h1>
            <p className="max-w-md text-lg text-qcm-muted dark:text-foreground/70">
              {resultsSummary.description}
            </p>
            <div className="mt-6 flex flex-wrap gap-4">
              <button
                type="button"
                className="rounded-xl bg-black px-8 py-4 text-sm font-medium text-white transition-colors hover:bg-black/85 dark:bg-white dark:text-ink"
              >
                Review Explanations
              </button>
              <button
                type="button"
                onClick={() => router.push("/dashboard/qcm/session")}
                className="rounded-xl bg-[#545f73] px-8 py-4 text-sm font-medium text-white transition-colors hover:bg-[#454e60]"
              >
                Retake This Exam
              </button>
              <button
                type="button"
                onClick={() => router.push("/dashboard/qcm")}
                className="rounded-xl bg-[#eae7e9] px-8 py-4 text-sm font-medium text-[#45464d] transition-colors hover:bg-[#e0dcde] dark:bg-white/15 dark:text-foreground"
              >
                Back to Library
              </button>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center gap-6 lg:items-end">
            <ScoreRing score={resultsSummary.score} />
            <div className="flex gap-10">
              <div className="text-right">
                <p className="text-xs font-semibold tracking-wide text-[#45464d] dark:text-foreground/60">
                  Time Taken
                </p>
                <p className="text-2xl font-medium tracking-tight text-foreground">
                  {resultsSummary.timeTaken}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs font-semibold tracking-wide text-[#45464d] dark:text-foreground/60">
                  Correct Ans.
                </p>
                <p className="text-2xl font-medium tracking-tight text-foreground">
                  {resultsSummary.correct}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Analytics + review */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        {/* Category breakdown */}
        <section className="h-fit rounded-2xl border border-qcm-line bg-card p-6 dark:border-white/10">
          <h3 className="text-2xl font-medium tracking-tight text-foreground">
            Category Breakdown
          </h3>
          <div className="mt-8 flex flex-col gap-8">
            {categoryBreakdown.map((cat) => (
              <div key={cat.label} className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-foreground">
                    {cat.label}
                  </span>
                  <span className="text-sm font-bold text-foreground">
                    {cat.value}%
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#eae7e9] dark:bg-white/10">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      cat.tone === "danger"
                        ? "bg-qcm-danger"
                        : "bg-[#545f73] dark:bg-primary"
                    )}
                    style={{ width: `${cat.value}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-8 border-t border-qcm-line pt-6 dark:border-white/10">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#45464d] dark:text-foreground/60">
                Global Average
              </span>
              <span className="text-2xl font-medium tracking-tight text-foreground">
                {globalAverage.value}%
              </span>
            </div>
            <p className="mt-1 text-xs font-semibold tracking-wide text-[#545f73] dark:text-muted-foreground">
              {globalAverage.caption}
            </p>
          </div>
        </section>

        {/* Question review */}
        <section className="flex flex-col gap-6">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-3xl font-semibold tracking-tight text-foreground">
              Question Review
            </h2>
            <div className="flex gap-2">
              {(
                [
                  { id: "all", label: "All Questions" },
                  { id: "incorrect", label: "Incorrect Only" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={cn(
                    "rounded-full px-4 py-1 text-xs font-semibold tracking-wide transition-colors",
                    filter === f.id
                      ? "bg-[#eae7e9] text-[#45464d] dark:bg-white/15 dark:text-foreground"
                      : "text-[#45464d] hover:bg-[#eae7e9] dark:text-foreground/70 dark:hover:bg-white/10"
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            {visible.map((q) => (
              <article
                key={q.id}
                className="flex items-start gap-4 rounded-2xl border border-qcm-line bg-card p-6 dark:border-white/10"
              >
                <span
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-full",
                    q.correct
                      ? "bg-[#545f73]/10 text-[#545f73] dark:text-foreground"
                      : "bg-qcm-danger/10 text-qcm-danger"
                  )}
                >
                  {q.correct ? (
                    <Check className="size-5" strokeWidth={2.5} aria-hidden />
                  ) : (
                    <X className="size-5" strokeWidth={2.5} aria-hidden />
                  )}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold tracking-wide text-[#45464d] dark:text-foreground/70">
                      Question {q.number} • {q.category}
                    </span>
                    <span className="rounded bg-[#eae7e9] px-2 py-1 text-[10px] uppercase tracking-wide text-[#45464d] dark:bg-white/15 dark:text-foreground/70">
                      {q.difficulty} Difficulty
                    </span>
                  </div>
                  <p className="mt-1 truncate text-base text-foreground">
                    {q.prompt}
                  </p>
                  <div className="mt-2 flex items-center gap-8">
                    <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#45464d] dark:text-foreground/70">
                      <Clock className="size-3.5" aria-hidden />
                      {q.timeTaken}
                    </span>
                    <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#45464d] dark:text-foreground/70">
                      <Users className="size-3.5" aria-hidden />
                      {q.correctRate}% Correct rate
                    </span>
                  </div>
                </div>

                <ChevronRight
                  className="size-4 shrink-0 self-center text-[#45464d] dark:text-foreground/50"
                  aria-hidden
                />
              </article>
            ))}
          </div>

          <div className="flex justify-center pt-4">
            <button
              type="button"
              className="rounded-xl px-8 py-4 text-sm font-medium text-[#545f73] transition-colors hover:bg-[#eae7e9] dark:text-foreground/70 dark:hover:bg-white/10"
            >
              Load More Questions
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
