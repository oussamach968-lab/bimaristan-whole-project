"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Pencil, Trash2, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { updateQuestion, deleteQuestion } from "@/app/(app)/dashboard/admin/qcm/actions";
import { RichEditor } from "@/components/dashboard/qcm/rich-editor";
import { ImageUpload } from "@/components/dashboard/qcm/image-upload";
import type { AdminQuestion } from "@/lib/qcm-admin-loader";

const LETTERS = ["A", "B", "C", "D", "E", "F"];
const DIFFICULTIES = ["easy", "medium", "hard"];

export function EditableQuestion({ q, index }: { q: AdminQuestion; index: number }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(q.questionText);
  const [explanation, setExplanation] = useState(q.explanation ?? "");
  const [imageUrl, setImageUrl] = useState<string | null>(q.imageUrl ?? null);
  const [difficulty, setDifficulty] = useState(q.difficulty ?? "medium");
  const [options, setOptions] = useState(
    q.options.length ? q.options.map((o) => o.text) : ["", ""]
  );
  const [correct, setCorrect] = useState<number[]>(
    q.options.map((o, i) => (o.isCorrect ? i : -1)).filter((i) => i >= 0)
  );
  const [showEn, setShowEn] = useState(
    !!(q.questionTextEn || q.explanationEn || q.options.some((o) => o.textEn))
  );
  const [textEn, setTextEn] = useState(q.questionTextEn);
  const [explanationEn, setExplanationEn] = useState(q.explanationEn);
  const [optionsEn, setOptionsEn] = useState<string[]>(
    q.options.length ? q.options.map((o) => o.textEn) : ["", ""]
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggleCorrect(i: number) {
    setCorrect((c) => (c.includes(i) ? c.filter((x) => x !== i) : [...c, i]));
  }
  function setOptionEn(i: number, val: string) {
    setOptionsEn((o) => {
      const n = [...o];
      while (n.length <= i) n.push("");
      n[i] = val;
      return n;
    });
  }
  function setOption(i: number, val: string) {
    setOptions((o) => o.map((x, idx) => (idx === i ? val : x)));
  }
  function reset() {
    setText(q.questionText);
    setExplanation(q.explanation ?? "");
    setDifficulty(q.difficulty ?? "medium");
    setOptions(q.options.length ? q.options.map((o) => o.text) : ["", ""]);
    setCorrect(q.options.map((o, i) => (o.isCorrect ? i : -1)).filter((i) => i >= 0));
    setTextEn(q.questionTextEn);
    setExplanationEn(q.explanationEn);
    setOptionsEn(q.options.length ? q.options.map((o) => o.textEn) : ["", ""]);
    setError(null);
    setEditing(false);
  }
  function save() {
    setError(null);
    startTransition(async () => {
      const res = await updateQuestion(q.id, {
        questionText: text,
        explanation,
        difficulty,
        options,
        correct,
        imageUrl: imageUrl || undefined,
        questionTextEn: textEn,
        explanationEn,
        optionsEn,
      });
      if (!res.ok) setError(res.error);
      else {
        setEditing(false);
        router.refresh();
      }
    });
  }

  function remove() {
    if (!confirm("Delete this question? This cannot be undone.")) return;
    startTransition(async () => {
      const res = await deleteQuestion(q.id);
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  }

  if (!editing) {
    return (
      <div className="rounded-lg border border-qcm-line p-3 dark:border-white/10">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1">
            {(q.examYear || q.sessionType) && (
              <div className="mb-1 flex flex-wrap items-center gap-1.5">
                {q.examYear && (
                  <span className="rounded-full bg-qcm-blue/10 px-2 py-0.5 text-xs font-semibold text-qcm-blue">{q.examYear}</span>
                )}
                {q.sessionType && (
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${q.sessionType === "rattrapage" ? "bg-amber-500/10 text-amber-600" : "bg-green-500/10 text-green-700"}`}>
                    {q.sessionType === "rattrapage" ? "Rattrapage" : "Ordinaire"}
                  </span>
                )}
              </div>
            )}
            <p className="text-sm font-medium text-foreground">
              {index + 1}. {q.questionText}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              onClick={() => setEditing(true)}
              className="rounded p-1 text-qcm-muted hover:text-qcm-blue dark:text-muted-foreground"
              aria-label="Edit question"
            >
              <Pencil className="size-4" />
            </button>
            <button
              onClick={remove}
              disabled={pending}
              className="rounded p-1 text-qcm-muted hover:text-destructive disabled:opacity-40 dark:text-muted-foreground"
              aria-label="Delete question"
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        </div>
        <p className="mt-1 text-xs text-qcm-muted dark:text-foreground/60">
          {q.optionCount} options{q.isActive ? "" : " · pending review"}
        </p>
      </div>
    );
  }

  const inputClass =
    "w-full rounded-lg border border-qcm-line bg-card px-3 py-2 text-sm text-foreground outline-none focus:border-qcm-blue dark:border-white/15";

  return (
    <div className="rounded-lg border border-qcm-blue/40 bg-qcm-blue/5 p-4">
      <label className="text-xs font-semibold text-foreground">Question</label>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} className={cn(inputClass, "mt-1")} />
      <p className="mt-3 text-xs font-medium text-foreground">Question image</p>
      <ImageUpload value={imageUrl} onChange={setImageUrl} />

      <div className="mt-3">
        <label className="text-xs font-semibold text-foreground">Options (check the correct ones)</label>
        <div className="mt-1 space-y-2">
          {options.map((opt, i) => (
            <div key={i} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => toggleCorrect(i)}
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-md border text-xs font-bold",
                  correct.includes(i)
                    ? "border-qcm-teal bg-qcm-teal text-white"
                    : "border-qcm-line text-qcm-muted dark:border-white/15 dark:text-muted-foreground"
                )}
              >
                {correct.includes(i) ? <Check className="size-4" /> : LETTERS[i]}
              </button>
              <input value={opt} onChange={(e) => setOption(i, e.target.value)} className={inputClass} placeholder={`Option ${LETTERS[i]}`} />
              {options.length > 2 && (
                <button type="button" onClick={() => { setOptions((o) => o.filter((_, idx) => idx !== i)); setOptionsEn((o) => o.filter((_, idx) => idx !== i)); setCorrect((c) => c.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x))); }} className="text-qcm-muted hover:text-destructive dark:text-muted-foreground" aria-label="Remove option">
                  <X className="size-4" />
                </button>
              )}
            </div>
          ))}
        </div>
        {options.length < 6 && (
          <button type="button" onClick={() => { setOptions((o) => [...o, ""]); setOptionsEn((o) => [...o, ""]); }} className="mt-2 text-xs font-medium text-qcm-blue">
            + Add option
          </button>
        )}
      </div>

      <div className="mt-3">
        <label className="text-xs font-semibold text-foreground">Explanation (optional)</label>
        <RichEditor value={explanation} onChange={setExplanation} minRows={2} />
      </div>

      <div className="mt-4 rounded-lg border border-qcm-line dark:border-white/15" data-testid="edit-english">
        <button
          type="button"
          onClick={() => setShowEn((v) => !v)}
          className="flex w-full items-center justify-between px-3 py-2.5 text-sm font-semibold text-foreground"
          aria-expanded={showEn}
        >
          <span>English version</span>
          <span className="text-xs text-qcm-muted dark:text-muted-foreground">{showEn ? "▲ hide" : "▼ show"}</span>
        </button>
        {showEn && (
          <div className="space-y-3 border-t border-qcm-line px-3 pb-3 pt-3 dark:border-white/15">
            <div>
              <label className="text-xs font-semibold text-foreground">Question (EN)</label>
              <textarea value={textEn} onChange={(e) => setTextEn(e.target.value)} rows={2} className={cn(inputClass, "mt-1")} placeholder="English version of the question…" data-testid="en-question" />
            </div>
            <div>
              <label className="text-xs font-semibold text-foreground">Options (EN), same order as above</label>
              <div className="mt-1 space-y-2">
                {options.map((_, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-qcm-line text-xs font-bold text-qcm-muted dark:border-white/15 dark:text-muted-foreground">{LETTERS[i]}</span>
                    <input value={optionsEn[i] ?? ""} onChange={(e) => setOptionEn(i, e.target.value)} className={inputClass} placeholder={`Option ${LETTERS[i]} (English)`} data-testid={`en-option-${i}`} />
                  </div>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-foreground">Explanation (EN)</label>
              <RichEditor value={explanationEn} onChange={setExplanationEn} minRows={2} />
            </div>
          </div>
        )}
      </div>

      <div className="mt-3">
        <label className="text-xs font-semibold text-foreground">Difficulty</label>
        <div className="mt-1 flex gap-2">
          {DIFFICULTIES.map((d) => (
            <button key={d} type="button" onClick={() => setDifficulty(d)} className={cn("rounded-full border px-3 py-1 text-xs font-medium capitalize", difficulty === d ? "border-qcm-blue bg-qcm-blue text-white" : "border-qcm-line text-foreground dark:border-white/15")}>
              {d}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="mt-3 text-sm font-medium text-destructive">{error}</p>}

      <div className="mt-4 flex gap-2">
        <button onClick={save} disabled={pending} className="inline-flex items-center gap-1 rounded-lg bg-qcm-blue px-4 py-2 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60">
          <Check className="size-4" /> {pending ? "Saving…" : "Save changes"}
        </button>
        <button onClick={reset} className="rounded-lg border border-qcm-line px-4 py-2 text-sm font-medium text-foreground dark:border-white/15">
          Cancel
        </button>
      </div>
    </div>
  );
}
