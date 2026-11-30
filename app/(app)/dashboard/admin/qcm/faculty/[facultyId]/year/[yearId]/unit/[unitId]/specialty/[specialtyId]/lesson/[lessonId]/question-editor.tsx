"use client";

import { useState, useTransition } from "react";
import { Check, Plus } from "lucide-react";

import { cn } from "@/lib/utils";
import { createQuestion } from "@/app/(app)/dashboard/admin/qcm/actions";
import { ImageUpload } from "@/components/dashboard/qcm/image-upload";
import { RichEditor } from "@/components/dashboard/qcm/rich-editor";

const LETTERS = ["A", "B", "C", "D", "E"];

export function QuestionEditor({
  unitId,
  specialtyId,
  lessonId,
  existingExamYears = [],
}: {
  unitId: string;
  specialtyId: string;
  lessonId: string;
  existingExamYears?: string[];
}) {
  const [questionText, setQuestionText] = useState("");
  const [explanation, setExplanation] = useState("");
  const [difficulty, setDifficulty] = useState("medium");
  const [options, setOptions] = useState<string[]>(["", "", "", "", ""]);
  const [correct, setCorrect] = useState<Set<number>>(new Set());
  const [examYear, setExamYear] = useState("");
  const [isNewYear, setIsNewYear] = useState(existingExamYears.length === 0);
  const [newYearInput, setNewYearInput] = useState("");
  const [sessionType, setSessionType] = useState<"regular" | "rattrapage">("regular");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [showEnglish, setShowEnglish] = useState(false);
  const [questionTextEn, setQuestionTextEn] = useState("");
  const [explanationEn, setExplanationEn] = useState("");
  const [optionsEn, setOptionsEn] = useState<string[]>(["", "", "", "", ""]);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function reset() {
    setQuestionText("");
    setExplanation("");
    setDifficulty("medium");
    setExamYear("");
    setIsNewYear(existingExamYears.length === 0);
    setNewYearInput("");
    setSessionType("regular");
    setImageUrl(null);
    setShowEnglish(false);
    setQuestionTextEn("");
    setExplanationEn("");
    setOptionsEn(["", "", "", "", ""]);
    setOptions(["", "", "", "", ""]);
    setCorrect(new Set());
  }

  function submit() {
    setError(null);
    setDone(null);
    startTransition(async () => {
      const res = await createQuestion(unitId, specialtyId, lessonId, {
        questionText,
        explanation,
        difficulty,
        options,
        correct: Array.from(correct),
        examYear: (isNewYear ? newYearInput : examYear) || undefined,
        sessionType,
        imageUrl: imageUrl || undefined,
        questionTextEn: questionTextEn.trim() || undefined,
        explanationEn: explanationEn.trim() || undefined,
        optionsEn: optionsEn.some((o) => o.trim()) ? optionsEn : undefined,
      });
      if (!res.ok) setError(res.error);
      else {
        setDone(res.published === false ? "Question added. It was sent for review before students can see it." : "Question added.");
        reset();
      }
    });
  }

  return (
    <div className="rounded-xl border border-qcm-line bg-card p-6 dark:border-white/10">
      <h2 className="text-lg font-semibold text-foreground">Add a Question</h2>

      {/* Exam year + session type */}
      <div className="mt-4 grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-foreground">Exam year</label>
          {!isNewYear ? (
            <div className="mt-1.5 flex gap-1">
              <select
                value={examYear}
                onChange={(e) => setExamYear(e.target.value)}
                className="h-10 min-w-0 flex-1 rounded-lg border border-qcm-line bg-card px-2 text-sm text-foreground dark:border-white/15"
              >
                <option value="">— pick a year —</option>
                {existingExamYears.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setIsNewYear(true)}
                title="Add a new year"
                className="flex h-10 items-center rounded-lg border border-qcm-line bg-card px-2 text-xs font-semibold text-qcm-blue hover:bg-black/[0.03] dark:border-white/15"
              >+ New</button>
            </div>
          ) : (
            <div className="mt-1.5 flex gap-1">
              <input
                type="text"
                value={newYearInput}
                onChange={(e) => setNewYearInput(e.target.value)}
                placeholder="e.g. 2026"
                maxLength={4}
                className="h-10 min-w-0 flex-1 rounded-lg border border-qcm-line bg-card px-3 text-sm text-foreground dark:border-white/15"
              />
              {existingExamYears.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsNewYear(false)}
                  title="Back to saved years"
                  className="flex h-10 items-center rounded-lg border border-qcm-line bg-card px-2 text-xs text-qcm-muted hover:bg-black/[0.03] dark:border-white/15 dark:text-muted-foreground"
                >↩</button>
              )}
            </div>
          )}
        </div>
        <div>
          <label className="block text-sm font-medium text-foreground">Session</label>
          <select
            value={sessionType}
            onChange={(e) => setSessionType(e.target.value as "regular" | "rattrapage")}
            className="mt-1.5 h-10 w-full rounded-lg border border-qcm-line bg-card px-3 text-sm text-foreground dark:border-white/15"
          >
            <option value="regular">Regular (Ordinaire)</option>
            <option value="rattrapage">Rattrapage</option>
          </select>
        </div>
      </div>

      <label className="mt-4 block text-sm font-medium text-foreground">Question text</label>
      <textarea
        value={questionText}
        onChange={(e) => setQuestionText(e.target.value)}
        rows={3}
        placeholder="Type the question…"
        className="mt-2 w-full rounded-lg border border-qcm-line bg-card p-3 text-base text-foreground outline-none focus:border-qcm-blue dark:border-white/15"
      />

      <label className="mt-4 block text-sm font-medium text-foreground">
        Question image <span className="text-xs font-normal text-qcm-muted dark:text-muted-foreground">(optional — for diagrams or drawings)</span>
      </label>
      <ImageUpload value={imageUrl} onChange={setImageUrl} />

      <p className="mt-5 text-sm font-medium text-foreground">
        Options — tick the correct one(s)
      </p>
      <div className="mt-2 flex flex-col gap-2">
        {options.map((opt, i) => {
          const isCorrect = correct.has(i);
          return (
            <div key={i} className="flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  setCorrect((prev) => {
                    const next = new Set(prev);
                    next.has(i) ? next.delete(i) : next.add(i);
                    return next;
                  })
                }
                aria-label={`Mark ${LETTERS[i]} correct`}
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-lg border text-sm font-bold transition-colors",
                  isCorrect
                    ? "border-qcm-teal bg-qcm-teal text-white"
                    : "border-qcm-line text-foreground hover:border-qcm-teal/50 dark:border-white/15"
                )}
              >
                {isCorrect ? <Check className="size-4" strokeWidth={3} /> : LETTERS[i]}
              </button>
              <input
                value={opt}
                onChange={(e) =>
                  setOptions((prev) => prev.map((o, idx) => (idx === i ? e.target.value : o)))
                }
                placeholder={`Option ${LETTERS[i]}`}
                className="h-10 min-w-0 flex-1 rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground outline-none focus:border-qcm-blue dark:border-white/15"
              />
            </div>
          );
        })}
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-sm font-medium text-foreground">Difficulty</label>
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            className="mt-2 h-10 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground dark:border-white/15"
          >
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        </div>
      </div>

      <label className="mt-4 block text-sm font-medium text-foreground">
        Explanation <span className="text-xs font-normal text-qcm-muted dark:text-muted-foreground">(shown after Check — supports bold, color, images)</span>
      </label>
      <RichEditor
        value={explanation}
        onChange={setExplanation}
        placeholder="Why the correct answer is correct…"
        minRows={3}
      />

      {error && <p className="mt-4 text-sm font-medium text-destructive">{error}</p>}
      {done && <p className="mt-4 text-sm font-medium text-qcm-teal">{done}</p>}

      {/* English translation (collapsible) */}
      <div className="mt-5 rounded-lg border border-qcm-line dark:border-white/15">
        <button
          type="button"
          onClick={() => setShowEnglish((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold text-foreground hover:bg-black/[0.02] dark:hover:bg-white/5"
        >
          <span>English translation (optional)</span>
          <span className="text-xs text-qcm-muted dark:text-muted-foreground">{showEnglish ? "▲" : "▼"}</span>
        </button>
        {showEnglish && (
          <div className="border-t border-qcm-line px-4 pb-4 pt-3 dark:border-white/15">
            <label className="block text-xs font-medium text-foreground">Question (EN)</label>
            <textarea
              value={questionTextEn}
              onChange={(e) => setQuestionTextEn(e.target.value)}
              rows={2}
              placeholder="English version of the question…"
              className="mt-1 w-full rounded-lg border border-qcm-line bg-card p-3 text-sm text-foreground outline-none focus:border-qcm-blue dark:border-white/15"
            />
            <p className="mt-3 text-xs font-medium text-foreground">Answer options (EN) — same order as French</p>
            {optionsEn.map((opt, i) => (
              <input
                key={i}
                value={opt}
                onChange={(e) => { const n = [...optionsEn]; n[i] = e.target.value; setOptionsEn(n); }}
                placeholder={`Option ${["A","B","C","D","E"][i]} (English)`}
                className="mt-1 h-9 w-full rounded-lg border border-qcm-line bg-card px-3 text-sm text-foreground outline-none focus:border-qcm-blue dark:border-white/15"
              />
            ))}
            <label className="mt-3 block text-xs font-medium text-foreground">Explanation (EN)</label>
            <textarea
              value={explanationEn}
              onChange={(e) => setExplanationEn(e.target.value)}
              rows={2}
              placeholder="English explanation…"
              className="mt-1 w-full rounded-lg border border-qcm-line bg-card p-3 text-sm text-foreground outline-none focus:border-qcm-blue dark:border-white/15"
            />
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={submit}
        disabled={pending}
        className="mt-5 inline-flex items-center gap-2 rounded-lg bg-qcm-blue px-6 py-3 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60"
      >
        <Plus className="size-4" />
        {pending ? "Saving…" : "Add Question"}
      </button>
    </div>
  );
}
