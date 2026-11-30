"use client";

import { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, FileUp, ListChecks, Upload, X } from "lucide-react";

import type { CustomDraft } from "@/components/exams/admin/custom-question-editor";
import { parseQuestions, type ParsedQuestion } from "@/lib/question-import-parser";
import { parseCorrection } from "@/lib/exam-calc";
import { readDocxText } from "@/lib/docx-text";
import { cn } from "@/lib/utils";

const LETTERS = "ABCDEFGH";
const MAX_QUESTIONS = 300;

const EXAMPLE = `1. Parmi les propositions suivantes, laquelle est exacte ?
A. Première proposition
B. Deuxième proposition
C. Troisième proposition
D. Quatrième proposition
E. Cinquième proposition
Réponse: B, C
Explication: Pourquoi B et C sont exactes.

2. Question suivante ?
A. ...`;

const btn =
  "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-btn bg-primary px-4 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60";
const btnGhost =
  "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-btn border border-qcm-line px-4 text-sm font-medium text-ink hover:bg-tint disabled:opacity-60 dark:border-white/15 dark:text-foreground";
const textarea =
  "w-full rounded-btn border border-qcm-line bg-card px-3 py-2 font-mono text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:border-white/15 dark:text-foreground";

type Item = ParsedQuestion;

/** Exam questions don't need all five options (2 to 5 is fine), and must fit the exam limits. */
function adapt(q: ParsedQuestion): Item {
  const errors = q.errors.filter((e) => !(q.options.length >= 2 && /all five \(A to E\) are needed/.test(e)));
  if (q.options.length === 1) errors.push("Only 1 option found: at least 2 are needed.");
  if (q.question.length > 2000) errors.push("The question is longer than 2000 characters.");
  if (q.explanation.length > 4000) errors.push("The explanation is longer than 4000 characters.");
  if (q.options.some((o) => o.length > 500)) errors.push("An option is longer than 500 characters.");
  return { ...q, errors };
}

/**
 * "Import many questions at once" for an exam blanc: paste text (or a Word / .txt file),
 * optionally paste the correction separately ("1. ABC 2. BD …"), check, then add them
 * to the exam as its own questions. Nothing is saved until the exam itself is saved.
 */
export function ExamBulkImport({ onAdd, onClose }: { onAdd: (drafts: CustomDraft[]) => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const [key, setKey] = useState("");
  const [items, setItems] = useState<Item[] | null>(null);
  const [include, setInclude] = useState<Set<number>>(new Set());
  const [notes, setNotes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function loadFile(f: File | undefined) {
    if (!f) return;
    setError(null);
    try {
      const name = f.name.toLowerCase();
      if (name.endsWith(".docx")) setText(await readDocxText(f));
      else if (name.endsWith(".txt") || name.endsWith(".md") || f.type.startsWith("text/")) setText(await f.text());
      else if (name.endsWith(".pdf")) setError("PDF files can't be read directly. Open the PDF, select the text, copy it and paste it in the box.");
      else if (name.endsWith(".doc")) setError("Old .doc files can't be read. In Word choose Save As → .docx, or copy and paste the text.");
      else setError("Please choose a Word (.docx) or text (.txt) file, or paste the text.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read this file.");
    }
    setItems(null);
  }

  function check() {
    setError(null);
    const nn: string[] = [];
    let list = parseQuestions(text).map(adapt);
    if (list.length > MAX_QUESTIONS) {
      nn.push(`Only the first ${MAX_QUESTIONS} questions are used (an exam holds up to ${MAX_QUESTIONS}).`);
      list = list.slice(0, MAX_QUESTIONS);
    }
    // separate correction: question number -> letters
    if (key.trim()) {
      const c = parseCorrection(key, "mcq", 5);
      if (!c.ok) {
        setError(`Correction: ${c.error}`);
        setItems(null);
        return;
      }
      const byNumber = (q: Item) => {
        const n = q.sourceNumber && /^\d+$/.test(q.sourceNumber) ? Number(q.sourceNumber) : q.position;
        return c.answers[n - 1];
      };
      let used = 0;
      list = list.map((q) => {
        const letters = byNumber(q);
        if (!letters) return q;
        used++;
        if (letters === "X") return { ...q, errors: [...q.errors, "Cancelled in the correction (X): left out."] };
        const correct = letters.split("").map((l) => LETTERS.indexOf(l)).sort((a, b) => a - b);
        const errors = q.errors.filter((e) => !/No correct answer found|answer points to an option/.test(e));
        const warnings = [...q.warnings];
        if (q.correct.length && q.correct.join() !== correct.join()) warnings.push(`The answer in the text (${q.correct.map((i) => LETTERS[i]).join("")}) differs from the correction (${letters}): the correction was used.`);
        if (correct.some((i) => i >= q.options.length)) errors.push(`The correction (${letters}) points to an option this question doesn't have.`);
        return { ...q, correct, errors, warnings };
      });
      if (c.answers.length !== list.length) nn.push(`The correction has ${c.answers.length} answers and the text has ${list.length} questions. Check that they match.`);
      if (used === 0) nn.push("No question number matched the correction.");
    }
    setNotes(nn);
    setItems(list);
    setInclude(new Set(list.filter((q) => q.errors.length === 0).map((q) => q.position)));
    if (list.length === 0) setError("No questions were found. Each question needs options starting with A. B. C. … and an answer (a line like “Réponse: A”, or the correction box). See the example.");
  }

  function add() {
    if (!items) return;
    const chosen = items.filter((q) => include.has(q.position) && q.errors.length === 0);
    if (!chosen.length) return;
    onAdd(
      chosen.map((q) => ({
        text: q.question,
        explanation: q.explanation,
        options: q.options.map((o, i) => ({ text: o, correct: q.correct.includes(i) })),
      }))
    );
  }

  const ready = items ? items.filter((q) => q.errors.length === 0).length : 0;
  const selected = items ? items.filter((q) => include.has(q.position) && q.errors.length === 0).length : 0;

  return (
    <div className="rounded-card border border-qcm-line bg-card p-4 dark:border-white/15" data-testid="exam-bulk">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Upload className="size-4" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-ink dark:text-foreground">Import many questions at once</p>
            <p className="text-xs text-qcm-muted dark:text-muted-foreground">Paste from Word or PDF, or upload a Word / .txt file. You check everything before it is added.</p>
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1.5 text-qcm-muted hover:bg-tint">
          <X className="size-4" />
        </button>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,300px)]">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-ink dark:text-foreground">1. The questions</p>
            <input ref={fileRef} type="file" accept=".docx,.txt,.md,text/plain" className="hidden" data-testid="exam-bulk-file" onChange={(e) => { void loadFile(e.target.files?.[0]); e.target.value = ""; }} />
            <button type="button" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary" onClick={() => fileRef.current?.click()}>
              <FileUp className="size-4" aria-hidden /> Upload a Word / .txt file
            </button>
          </div>
          <textarea className={cn(textarea, "mt-2")} rows={12} value={text} onChange={(e) => { setText(e.target.value); setItems(null); }} placeholder={EXAMPLE} data-testid="exam-bulk-text" />
        </div>
        <div>
          <p className="text-sm font-medium text-ink dark:text-foreground">2. Correction (optional)</p>
          <p className="text-xs text-qcm-muted dark:text-muted-foreground">If the answers are on a separate sheet, paste them here: “1. ABC 2. BD 3. E …” (X = cancelled). They replace any “Réponse:” lines.</p>
          <textarea className={cn(textarea, "mt-2")} rows={8} value={key} onChange={(e) => { setKey(e.target.value); setItems(null); }} placeholder={"1. ABC\n2. BD\n3. E"} data-testid="exam-bulk-key" />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" className={btnGhost} onClick={check} disabled={!text.trim()} data-testid="exam-bulk-check">
          <ListChecks className="size-4" aria-hidden /> Check the questions
        </button>
        {items && (
          <span className="text-sm text-qcm-muted dark:text-muted-foreground" data-testid="exam-bulk-summary">
            {items.length} found · {ready} ready{items.length - ready ? ` · ${items.length - ready} with problems` : ""}
          </span>
        )}
      </div>
      {error && <p role="alert" className="mt-3 rounded-btn bg-qcm-danger/10 p-3 text-sm text-qcm-danger" data-testid="exam-bulk-error">{error}</p>}
      {notes.map((n) => (
        <p key={n} className="mt-2 flex items-start gap-2 text-sm text-amber-700 dark:text-amber-300"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />{n}</p>
      ))}

      {items && items.length > 0 && (
        <>
          <ul className="mt-4 max-h-[460px] divide-y divide-qcm-line/60 overflow-y-auto rounded-card border border-qcm-line dark:divide-white/10 dark:border-white/15" data-testid="exam-bulk-list">
            {items.map((q) => {
              const bad = q.errors.length > 0;
              return (
                <li key={q.position} className={cn("flex gap-3 p-3 text-sm", bad && "bg-qcm-danger/5")} data-testid="exam-bulk-item" data-bad={bad ? "1" : "0"}>
                  <input
                    type="checkbox"
                    className="mt-1"
                    disabled={bad}
                    checked={!bad && include.has(q.position)}
                    onChange={(e) => setInclude((s) => { const n = new Set(s); if (e.target.checked) n.add(q.position); else n.delete(q.position); return n; })}
                    aria-label={`Question ${q.position}`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-ink dark:text-foreground">{q.sourceNumber ?? q.position}. {q.question || <em className="text-qcm-muted">no text</em>}</p>
                    <ul className="mt-1 space-y-0.5">
                      {q.options.map((o, i) => (
                        <li key={i} className={cn("text-xs", q.correct.includes(i) ? "font-semibold text-positive-deep dark:text-positive" : "text-qcm-muted dark:text-muted-foreground")}>
                          {LETTERS[i]}. {o} {q.correct.includes(i) ? "✓" : ""}
                        </li>
                      ))}
                    </ul>
                    {q.explanation && <p className="mt-1 line-clamp-2 text-xs italic text-qcm-muted">{q.explanation}</p>}
                    {q.errors.map((e) => <p key={e} className="mt-1 text-xs font-medium text-qcm-danger">✗ {e}</p>)}
                    {q.warnings.filter((w) => w !== "No explanation found.").map((w) => <p key={w} className="mt-1 text-xs text-amber-700 dark:text-amber-300">! {w}</p>)}
                    {bad && q.raw && <pre className="mt-1 max-h-24 overflow-auto whitespace-pre-wrap rounded bg-black/5 p-2 text-[11px] text-qcm-muted dark:bg-white/5">{q.raw}</pre>}
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" className={btn} disabled={selected === 0} onClick={add} data-testid="exam-bulk-add">
              <CheckCircle2 className="size-4" aria-hidden /> Add {selected} question{selected === 1 ? "" : "s"} to this exam
            </button>
            <span className="text-xs text-qcm-muted dark:text-muted-foreground">They are saved with the exam when you click Save.</span>
          </div>
        </>
      )}
    </div>
  );
}
