"use client";

import { useState } from "react";
import { Check, Languages, X } from "lucide-react";

import { sanitizeBasicHtml } from "@/lib/exam-format";
import type { ReviewQuestion } from "@/lib/exam-types";
import { cn } from "@/lib/utils";

import { T, useT } from "@/components/i18n/lang-provider";
const FILTERS = [
  { key: "all", label: "All" },
  { key: "incorrect", label: "Wrong" },
  { key: "partial", label: "Partial" },
  { key: "unanswered", label: "Unanswered" },
  { key: "correct", label: "Correct" },
] as const;

export function ReviewList({ review }: { review: ReviewQuestion[] }) {
  const tUi = useT();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const [en, setEn] = useState(false);
  const hasEn = review.some((q) => q.textEn || q.explanationEn || q.options.some((o) => o.textEn));
  const shown = review.filter((q) => filter === "all" || q.result === filter);
  const t = (fr: string, enText: string | null) => (en && enText ? enText : fr);

  return (
    <section aria-label={tUi("Correction")} className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            aria-pressed={filter === f.key}
            className={cn(
              "h-9 rounded-full px-3.5 text-sm font-medium transition-colors",
              filter === f.key
                ? "bg-primary text-white"
                : "border border-qcm-line text-ink hover:bg-tint dark:border-white/15 dark:text-foreground"
            )}
          >
            <T>{f.label}</T>{" "}
            <span className="opacity-70">
              {f.key === "all" ? review.length : review.filter((q) => q.result === f.key).length}
            </span>
          </button>
        ))}
        {hasEn ? (
          <button
            type="button"
            onClick={() => setEn((v) => !v)}
            aria-pressed={en}
            className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-btn border border-qcm-line px-3 text-xs font-medium text-ink hover:bg-tint dark:border-white/15 dark:text-foreground"
          >
            <Languages className="size-4" aria-hidden /> {en ? <T>{"EN"}</T> : <T>{"FR"}</T>}
          </button>
        ) : null}
      </div>

      {shown.length === 0 ? (
        <p className="rounded-card border border-dashed border-qcm-line p-6 text-center text-sm text-qcm-muted dark:border-white/15 dark:text-muted-foreground">
          <T>Nothing to show for this filter.</T>
        </p>
      ) : null}

      {shown.map((q) => (
        <article key={q.id} className="hairline rounded-card border bg-card p-5 shadow-card">
          <header className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium uppercase tracking-wide text-qcm-muted dark:text-muted-foreground">
              <T>Question </T>{q.position}
            </p>
            <span
              className={cn(
                "rounded-full px-2.5 py-1 text-xs font-medium",
                q.result === "correct"
                  ? "bg-positive/10 text-positive-deep dark:text-positive"
                  : q.result === "partial"
                    ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                    : q.result === "incorrect"
                      ? "bg-qcm-danger/10 text-qcm-danger"
                      : "bg-tint text-qcm-muted dark:text-muted-foreground"
              )}
            >
              {q.result === "correct"
                ? <T>{"Correct"}</T>
                : q.result === "partial"
                  ? `Partially correct · ${q.rightPicked} of ${q.rightTotal}`
                  : q.result === "incorrect"
                    ? <T>{"Wrong"}</T>
                    : <T>{"Unanswered"}</T>}
            </span>
          </header>
          <p className="mt-2 whitespace-pre-wrap text-base font-medium text-ink dark:text-foreground">{t(q.text, q.textEn)}</p>
          {q.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={q.imageUrl} alt="" className="mt-3 max-h-80 w-full rounded-card object-contain" />
          ) : null}
          <ul className="mt-4 space-y-2">
            {q.options.map((o, i) => {
              const correct = q.correctOptionIds.includes(o.id);
              const picked = q.selected.includes(o.id);
              // yellow only when the answer was partly right (no wrong option ticked)
              const missed = correct && !picked && q.selected.length > 0 && q.selected.every((id) => q.correctOptionIds.includes(id));
              return (
                <li
                  key={o.id}
                  className={cn(
                    "flex items-start gap-3 rounded-card border p-3 text-sm",
                    missed
                      ? "border-amber-400 bg-amber-400/15"
                      : correct
                      ? "border-positive bg-positive/10"
                      : picked
                        ? "border-qcm-danger bg-qcm-danger/10"
                        : "border-qcm-line dark:border-white/15"
                  )}
                >
                  <span
                    aria-hidden
                    className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-current text-xs font-semibold text-qcm-muted dark:text-muted-foreground"
                  >
                    <T>{String.fromCharCode(65 + i)}</T>
                  </span>
                  <span className="min-w-0 flex-1 whitespace-pre-wrap text-ink dark:text-foreground">{t(o.text, o.textEn)}</span>
                  <span className="flex shrink-0 items-center gap-1 text-xs font-medium">
                    {picked ? <span className="text-qcm-muted dark:text-muted-foreground"><T>Your answer</T></span> : null}
                    {missed ? <span className="text-amber-700 dark:text-amber-300"><T>Correct, not picked</T></span> : null}
                    {correct ? (
                      <Check className={missed ? "size-4 text-amber-600" : "size-4 text-positive"} aria-label={tUi("Correct option")} />
                    ) : picked ? (
                      <X className="size-4 text-qcm-danger" aria-label={tUi("Wrong option")} />
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
          {q.explanation ? (
            <div className="mt-4 rounded-card bg-tint p-3.5 text-sm text-ink dark:text-foreground">
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-qcm-muted dark:text-muted-foreground">
                <T>Explanation</T>
              </p>
              <div
                className="whitespace-pre-wrap [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5"
                dangerouslySetInnerHTML={{ __html: sanitizeBasicHtml(t(q.explanation, q.explanationEn)) }}
              />
            </div>
          ) : null}
        </article>
      ))}
    </section>
  );
}
