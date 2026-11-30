"use client";

import { useState } from "react";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";

import type { CustomOptionDraft } from "@/lib/exam-types";
import { cn } from "@/lib/utils";

export type CustomDraft = { text: string; explanation: string; options: CustomOptionDraft[] };

const input =
  "h-10 w-full rounded-btn border border-qcm-line bg-card px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:border-white/15 dark:text-foreground";
const textarea =
  "w-full rounded-btn border border-qcm-line bg-card px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:border-white/15 dark:text-foreground";
const btn =
  "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-btn bg-primary px-4 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60";
const btnGhost =
  "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-btn border border-qcm-line px-4 text-sm font-medium text-ink hover:bg-tint disabled:opacity-60 dark:border-white/15 dark:text-foreground";

const MAX_OPTIONS = 8;
const LETTERS = "ABCDEFGH";

export const emptyDraft = (): CustomDraft => ({
  text: "",
  explanation: "",
  options: [1, 2, 3, 4, 5].map(() => ({ text: "", correct: false })),
});

/** Why this draft can't be added yet (null = fine). Empty option rows are ignored. */
export function draftProblem(d: CustomDraft): string | null {
  if (d.text.trim() === "") return "Write the question first.";
  const filled = d.options.filter((o) => o.text.trim() !== "");
  if (filled.length < 2) return "Add at least 2 answer options.";
  if (!filled.some((o) => o.correct)) return "Tick at least one correct answer.";
  return null;
}

export function CustomQuestionEditor({
  initial,
  onSave,
  onCancel,
}: {
  initial: CustomDraft;
  onSave: (d: CustomDraft) => void;
  onCancel: () => void;
}) {
  const [d, setD] = useState<CustomDraft>(initial);
  const [showProblem, setShowProblem] = useState(false);
  const problem = draftProblem(d);
  const filled = d.options.filter((o) => o.text.trim() !== "").length;
  const correct = d.options.filter((o) => o.text.trim() !== "" && o.correct).length;

  function setOpt(i: number, patch: Partial<CustomOptionDraft>) {
    setD((c) => ({ ...c, options: c.options.map((o, j) => (j === i ? { ...o, ...patch } : o)) }));
  }

  return (
    <div className="space-y-4 rounded-card border border-primary/40 bg-tint/40 p-4 dark:border-primary/50">
      <label className="block text-sm">
        <span className="mb-1 block text-qcm-muted dark:text-muted-foreground">Question</span>
        <textarea
          className={textarea}
          rows={3}
          maxLength={2000}
          value={d.text}
          onChange={(e) => setD({ ...d, text: e.target.value })}
          placeholder="Write your question…"
        />
      </label>

      <div>
        <p className="mb-1 text-sm text-qcm-muted dark:text-muted-foreground">
          Answer options — tick every correct one ({correct} correct of {filled})
        </p>
        <ul className="space-y-2">
          {d.options.map((o, i) => (
            <li key={i} className="flex items-center gap-2">
              <input
                type="checkbox"
                aria-label={`Option ${LETTERS[i]} is correct`}
                className="size-4 shrink-0 accent-[#2563EB]"
                checked={o.correct}
                onChange={(e) => setOpt(i, { correct: e.target.checked })}
              />
              <span className="w-5 shrink-0 text-sm font-medium text-qcm-muted dark:text-muted-foreground">{LETTERS[i]}</span>
              <input
                className={input}
                aria-label={`Option ${LETTERS[i]}`}
                maxLength={500}
                value={o.text}
                onChange={(e) => setOpt(i, { text: e.target.value })}
                placeholder={`Option ${LETTERS[i]}`}
              />
              <button
                type="button"
                aria-label={`Remove option ${LETTERS[i]}`}
                className="rounded p-1.5 text-qcm-danger hover:bg-qcm-danger/10 disabled:opacity-30"
                disabled={d.options.length <= 2}
                onClick={() => setD((c) => ({ ...c, options: c.options.filter((_, j) => j !== i) }))}
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
        {d.options.length < MAX_OPTIONS ? (
          <button
            type="button"
            className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-primary"
            onClick={() => setD((c) => ({ ...c, options: [...c.options, { text: "", correct: false }] }))}
          >
            <Plus className="size-4" aria-hidden /> Add an option
          </button>
        ) : null}
        <p className="mt-1 text-xs text-qcm-muted dark:text-muted-foreground">
          Empty rows are ignored. If you tick more than one, students can pick several answers and get partial credit.
        </p>
      </div>

      <label className="block text-sm">
        <span className="mb-1 block text-qcm-muted dark:text-muted-foreground">
          Explanation (optional — shown in the correction)
        </span>
        <textarea
          className={textarea}
          rows={2}
          maxLength={4000}
          value={d.explanation}
          onChange={(e) => setD({ ...d, explanation: e.target.value })}
        />
      </label>

      {showProblem && problem ? (
        <p role="alert" className="inline-flex items-center gap-1.5 text-sm text-qcm-danger">
          <AlertTriangle className="size-4" aria-hidden /> {problem}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={cn(btn)}
          onClick={() => {
            if (problem) {
              setShowProblem(true);
              return;
            }
            onSave({
              text: d.text.trim(),
              explanation: d.explanation.trim(),
              options: d.options.filter((o) => o.text.trim() !== "").map((o) => ({ text: o.text.trim(), correct: o.correct })),
            });
          }}
        >
          Save question
        </button>
        <button type="button" className={btnGhost} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
