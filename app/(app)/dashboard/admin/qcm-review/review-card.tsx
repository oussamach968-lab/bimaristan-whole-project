"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";

import { cn } from "@/lib/utils";
import type { PendingQuestion } from "@/lib/qcm-review-loader";
import { approveQuestion, rejectQuestion } from "./actions";

const LETTERS = ["A", "B", "C", "D", "E"];

export function QuestionReviewCard({ q }: { q: PendingQuestion }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function act(fn: () => Promise<{ ok: boolean; error?: string }>) {
    setError(null);
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) setError(res.error ?? "Something went wrong.");
      else router.refresh();
    });
  }

  return (
    <div data-testid="question-card" className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10">
      <div className="flex items-start justify-between gap-4">
        <p className="font-semibold text-foreground">{q.questionText}</p>
        <span className="shrink-0 rounded-full bg-black/5 px-2 py-1 text-xs font-medium capitalize dark:bg-white/10">
          {q.difficulty}
        </span>
      </div>
      <p className="mt-1 text-xs text-qcm-muted dark:text-foreground/60">
        <span data-testid="question-place" className="font-medium text-foreground/80">{q.place}</span> · by {q.authorName}
      </p>

      <ul className="mt-4 space-y-2">
        {q.options.map((o, i) => (
          <li
            key={i}
            className={cn(
              "flex items-center gap-2 rounded-lg border px-3 py-2 text-sm",
              o.isCorrect
                ? "border-qcm-teal/40 bg-qcm-teal/10 text-foreground"
                : "border-qcm-line text-foreground dark:border-white/15"
            )}
          >
            <span className="font-semibold">{LETTERS[i]}.</span>
            <span className="flex-1">{o.text}</span>
            {o.isCorrect && <Check className="size-4 text-qcm-teal" />}
          </li>
        ))}
      </ul>

      {q.explanation && (
        <p className="mt-3 rounded-lg bg-qcm-tintbg p-3 text-sm text-foreground dark:bg-tint">
          <span className="font-semibold">Explanation: </span>
          {q.explanation}
        </p>
      )}

      <div className="mt-4 flex gap-2">
        <button
          onClick={() => act(() => approveQuestion(q.id))}
          disabled={pending}
          className="inline-flex items-center gap-1.5 rounded-lg bg-qcm-teal px-5 py-2 text-sm font-semibold text-white hover:bg-qcm-teal/90 disabled:opacity-60"
        >
          <Check className="size-4" /> Approve &amp; publish
        </button>
        <button
          onClick={() => act(() => rejectQuestion(q.id))}
          disabled={pending}
          className="inline-flex items-center gap-1.5 rounded-lg border border-qcm-line px-5 py-2 text-sm font-medium text-foreground hover:bg-destructive/10 hover:text-destructive dark:border-white/15"
        >
          <X className="size-4" /> Reject
        </button>
      </div>

      {error && <p className="mt-2 text-sm font-medium text-destructive">{error}</p>}
    </div>
  );
}
