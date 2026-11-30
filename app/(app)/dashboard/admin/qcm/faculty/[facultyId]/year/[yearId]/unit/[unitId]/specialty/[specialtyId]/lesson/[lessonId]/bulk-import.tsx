"use client";

import { useRef, useState, useTransition } from "react";
import { Check, FileUp, ListChecks, Upload, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { bulkCreateQuestions, type BulkQuestionInput } from "@/app/(app)/dashboard/admin/qcm/actions";
import { parseQuestions, type ParsedQuestion } from "@/lib/question-import-parser";
import { readDocxText } from "@/lib/docx-text";

const LETTERS = ["A", "B", "C", "D", "E"];
const CHUNK = 40;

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

type Item = ParsedQuestion & { en?: { question: string; options: string[]; explanation: string } };

export function BulkImport({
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
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [textEn, setTextEn] = useState("");
  const [showEn, setShowEn] = useState(false);
  const [examYear, setExamYear] = useState("");
  const [sessionType, setSessionType] = useState<"regular" | "rattrapage">("regular");
  const [difficulty, setDifficulty] = useState("medium");
  const [items, setItems] = useState<Item[] | null>(null);
  const [include, setInclude] = useState<Set<number>>(new Set());
  const [notes, setNotes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const fileEnRef = useRef<HTMLInputElement>(null);

  async function loadFile(f: File | undefined, set: (t: string) => void) {
    if (!f) return;
    setError(null);
    try {
      const name = f.name.toLowerCase();
      if (name.endsWith(".docx")) set(await readDocxText(f));
      else if (name.endsWith(".txt") || name.endsWith(".md") || f.type.startsWith("text/")) set(await f.text());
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
    setDone(null);
    const fr = parseQuestions(text);
    const nn: string[] = [];
    let merged: Item[] = fr;
    if (textEn.trim()) {
      const en = parseQuestions(textEn);
      if (en.length !== fr.length) {
        nn.push(`The English text has ${en.length} questions but the main text has ${fr.length}. English was not added: make both texts contain the same questions in the same order.`);
      } else {
        merged = fr.map((q, i) => {
          const e = en[i];
          if (e.options.length !== 5) {
            nn.push(`Question ${q.position}: the English version doesn't have 5 options, so it was left out.`);
            return q;
          }
          if (e.correct.join() !== q.correct.join() && q.correct.length) {
            nn.push(`Question ${q.position}: the English answer (${e.correct.map((c) => LETTERS[c]).join(", ")}) is different from the main one. Check it.`);
          }
          return { ...q, en: { question: e.question, options: e.options, explanation: e.explanation } };
        });
      }
    }
    setNotes(nn);
    setItems(merged);
    setInclude(new Set(merged.filter((q) => q.errors.length === 0).map((q) => q.position)));
    if (merged.length === 0) setError("No questions were found. Each question needs options starting with A. B. C. D. E. and a line like “Réponse: A”. See the example.");
  }

  function submit() {
    if (!items) return;
    const chosen = items.filter((q) => include.has(q.position) && q.errors.length === 0);
    if (chosen.length === 0) return;
    setError(null);
    setDone(null);
    startTransition(async () => {
      let created = 0;
      let published = true;
      for (let i = 0; i < chosen.length; i += CHUNK) {
        const slice = chosen.slice(i, i + CHUNK);
        setProgress(`Saving… ${Math.min(i + CHUNK, chosen.length)} / ${chosen.length}`);
        const payload: BulkQuestionInput[] = slice.map((q) => ({
          questionText: q.question,
          explanation: q.explanation,
          options: q.options,
          correct: q.correct,
          examYear: q.examYear,
          sessionType: q.sessionType,
          questionTextEn: q.en?.question,
          explanationEn: q.en?.explanation,
          optionsEn: q.en?.options,
        }));
        const res = await bulkCreateQuestions(
          unitId, specialtyId, lessonId,
          { difficulty, examYear: examYear || undefined, sessionType },
          payload
        );
        if (!res.ok) {
          setProgress(null);
          setError(
            (created > 0 ? `${created} question${created === 1 ? " was" : "s were"} saved before the problem. ` : "Nothing was saved from this part. ") +
              res.error
          );
          if (created > 0) {
            // keep only the ones not yet saved
            const savedPositions = new Set(chosen.slice(0, created).map((q) => q.position));
            setItems((prev) => prev && prev.filter((q) => !savedPositions.has(q.position)));
            setInclude((prev) => new Set([...prev].filter((p) => !savedPositions.has(p))));
          }
          return;
        }
        created += res.created;
        published = res.published;
      }
      setProgress(null);
      setDone(
        `${created} question${created === 1 ? "" : "s"} added.` +
          (published ? "" : " They were sent for review before students can see them.")
      );
      setItems(null);
      setText("");
      setTextEn("");
      setNotes([]);
    });
  }

  const ready = items ? items.filter((q) => q.errors.length === 0).length : 0;
  const problems = items ? items.length - ready : 0;
  const selected = items ? items.filter((q) => include.has(q.position) && q.errors.length === 0).length : 0;

  return (
    <div className="mb-8 rounded-xl border border-qcm-line bg-card dark:border-white/10" data-testid="bulk-import">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        data-testid="bulk-toggle"
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
      >
        <span className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-lg bg-qcm-blue/10 text-qcm-blue">
            <Upload className="size-4" />
          </span>
          <span>
            <span className="block text-base font-semibold text-foreground">Import many questions at once</span>
            <span className="block text-xs text-qcm-muted dark:text-muted-foreground">
              Paste text from Word or PDF, or upload a Word file. You check the result before anything is saved.
            </span>
          </span>
        </span>
        <span className="text-xs text-qcm-muted dark:text-muted-foreground">{open ? "▲" : "▼"}</span>
      </button>

      {done && !open && <p className="px-5 pb-4 text-sm font-medium text-qcm-teal">{done}</p>}

      {open && (
        <div className="border-t border-qcm-line px-5 pb-5 pt-4 dark:border-white/10">
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,320px)]">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-foreground">1. Paste your questions</p>
                <div>
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".docx,.txt,.md,text/plain"
                    className="hidden"
                    data-testid="bulk-file"
                    onChange={(e) => { void loadFile(e.target.files?.[0], setText); e.target.value = ""; }}
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-qcm-line bg-card px-3 py-1.5 text-xs font-semibold text-qcm-blue hover:bg-black/[0.03] dark:border-white/15"
                  >
                    <FileUp className="size-3.5" /> Upload Word / text file
                  </button>
                </div>
              </div>
              <textarea
                value={text}
                onChange={(e) => { setText(e.target.value); setItems(null); setDone(null); }}
                rows={12}
                data-testid="bulk-text"
                placeholder={EXAMPLE}
                className="mt-2 w-full rounded-lg border border-qcm-line bg-card p-3 font-mono text-sm text-foreground outline-none focus:border-qcm-blue dark:border-white/15"
              />

              <div className="mt-3 rounded-lg border border-qcm-line dark:border-white/15">
                <button
                  type="button"
                  onClick={() => setShowEn((v) => !v)}
                  className="flex w-full items-center justify-between px-3 py-2 text-xs font-semibold text-foreground"
                >
                  <span>English version (optional, same questions, same order)</span>
                  <span className="text-qcm-muted dark:text-muted-foreground">{showEn ? "▲" : "▼"}</span>
                </button>
                {showEn && (
                  <div className="border-t border-qcm-line p-3 dark:border-white/15">
                    <div className="mb-2 flex justify-end">
                      <input
                        ref={fileEnRef}
                        type="file"
                        accept=".docx,.txt,.md,text/plain"
                        className="hidden"
                        onChange={(e) => { void loadFile(e.target.files?.[0], setTextEn); e.target.value = ""; }}
                      />
                      <button
                        type="button"
                        onClick={() => fileEnRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-qcm-line bg-card px-3 py-1.5 text-xs font-semibold text-qcm-blue hover:bg-black/[0.03] dark:border-white/15"
                      >
                        <FileUp className="size-3.5" /> Upload English file
                      </button>
                    </div>
                    <textarea
                      value={textEn}
                      onChange={(e) => { setTextEn(e.target.value); setItems(null); }}
                      rows={8}
                      data-testid="bulk-text-en"
                      placeholder="Same format, in English. The answers must match the main text."
                      className="w-full rounded-lg border border-qcm-line bg-card p-3 font-mono text-sm text-foreground outline-none focus:border-qcm-blue dark:border-white/15"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <p className="text-sm font-medium text-foreground">2. Used when the text doesn't say</p>
              <div>
                <label htmlFor="bulk-year" className="block text-xs font-medium text-foreground">Exam year</label>
                <input
                  id="bulk-year"
                  list="bulk-years"
                  value={examYear}
                  onChange={(e) => setExamYear(e.target.value)}
                  maxLength={4}
                  placeholder="e.g. 2026 (optional)"
                  data-testid="bulk-year"
                  className="mt-1 h-10 w-full rounded-lg border border-qcm-line bg-card px-3 text-sm text-foreground dark:border-white/15"
                />
                <datalist id="bulk-years">{existingExamYears.map((y) => <option key={y} value={y} />)}</datalist>
              </div>
              <div>
                <label htmlFor="bulk-session" className="block text-xs font-medium text-foreground">Session</label>
                <select
                  id="bulk-session"
                  value={sessionType}
                  onChange={(e) => setSessionType(e.target.value as "regular" | "rattrapage")}
                  className="mt-1 h-10 w-full rounded-lg border border-qcm-line bg-card px-3 text-sm text-foreground dark:border-white/15"
                >
                  <option value="regular">Regular (Ordinaire)</option>
                  <option value="rattrapage">Rattrapage</option>
                </select>
              </div>
              <div>
                <label htmlFor="bulk-diff" className="block text-xs font-medium text-foreground">Difficulty</label>
                <select
                  id="bulk-diff"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-qcm-line bg-card px-3 text-sm text-foreground dark:border-white/15"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
              <button
                type="button"
                onClick={check}
                disabled={!text.trim() || pending}
                data-testid="bulk-check"
                className="mt-1 inline-flex items-center justify-center gap-2 rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60"
              >
                <ListChecks className="size-4" /> 3. Check the questions
              </button>
              <p className="text-xs leading-relaxed text-qcm-muted dark:text-muted-foreground">
                To mix years in one text, put a line like <b>2024</b> or <b>2023 Rattrapage</b> above the questions it
                applies to. It stays active until the next such line. Questions with no such line use the boxes above.
                <br /><br />
                Each question needs options A–E and an answer line such as <b>Réponse: A, C</b>. You can also mark the
                right options with <b>*</b> or <b>✓</b>. An <b>Explication:</b> line is optional. Images are not
                imported: add them afterwards with Edit.
              </p>
            </div>
          </div>

          {error && <p className="mt-4 text-sm font-medium text-destructive" data-testid="bulk-error">{error}</p>}
          {done && <p className="mt-4 text-sm font-medium text-qcm-teal" data-testid="bulk-done">{done}</p>}
          {notes.length > 0 && (
            <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-amber-700 dark:text-amber-400" data-testid="bulk-notes">
              {notes.map((n, i) => <li key={i}>{n}</li>)}
            </ul>
          )}

          {items && items.length > 0 && (
            <div className="mt-5" data-testid="bulk-preview">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-semibold text-foreground" data-testid="bulk-summary">
                  {items.length} found · <span className="text-qcm-teal">{ready} ready</span>
                  {problems > 0 && <> · <span className="text-destructive">{problems} need attention</span></>}
                </p>
                <button
                  type="button"
                  onClick={submit}
                  disabled={pending || selected === 0}
                  data-testid="bulk-submit"
                  className="inline-flex items-center gap-2 rounded-lg bg-qcm-teal px-5 py-2.5 text-sm font-semibold text-white hover:bg-qcm-teal/90 disabled:opacity-60"
                >
                  <Check className="size-4" />
                  {pending ? progress ?? "Saving…" : `Add ${selected} question${selected === 1 ? "" : "s"}`}
                </button>
              </div>
              {problems > 0 && (
                <p className="mt-1 text-xs text-qcm-muted dark:text-muted-foreground">
                  Questions with a problem are skipped. Fix them in your text and press Check again, or add them by hand afterwards.
                </p>
              )}

              <ol className="mt-3 flex max-h-[34rem] flex-col gap-2 overflow-y-auto pr-1">
                {items.map((q) => {
                  const bad = q.errors.length > 0;
                  const on = include.has(q.position) && !bad;
                  return (
                    <li
                      key={q.position}
                      data-testid={bad ? "bulk-item-bad" : "bulk-item"}
                      className={cn(
                        "rounded-lg border p-3 text-sm",
                        bad ? "border-destructive/40 bg-destructive/5" : "border-qcm-line dark:border-white/15",
                        !bad && !on && "opacity-50"
                      )}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={on}
                          disabled={bad}
                          aria-label={`Include question ${q.position}`}
                          onChange={() =>
                            setInclude((prev) => {
                              const n = new Set(prev);
                              n.has(q.position) ? n.delete(q.position) : n.add(q.position);
                              return n;
                            })
                          }
                          className="mt-1 size-4 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-foreground">
                            <span className="mr-1.5 text-qcm-muted dark:text-muted-foreground">#{q.position}</span>
                            {q.question || <em>(no question text)</em>}
                          </p>
                          <p className="mt-1 flex flex-wrap gap-1.5 text-[11px]" data-testid="bulk-meta">
                            <span className="rounded-full bg-qcm-blue/10 px-2 py-0.5 font-semibold text-qcm-blue">
                              {q.examYear || examYear || "No year"}
                            </span>
                            <span className="rounded-full bg-black/5 px-2 py-0.5 font-semibold text-qcm-muted dark:bg-white/10 dark:text-muted-foreground">
                              {(q.sessionType ?? sessionType) === "rattrapage" ? "Rattrapage" : "Regular"}
                            </span>
                          </p>
                          {q.options.length > 0 && (
                            <ul className="mt-1.5 space-y-0.5">
                              {q.options.map((o, i) => (
                                <li key={i} className={cn("flex gap-2 text-xs", q.correct.includes(i) ? "font-semibold text-qcm-teal" : "text-foreground/80")}>
                                  <span className="w-4 shrink-0">{LETTERS[i]}</span>
                                  <span className="min-w-0 break-words">{o}{q.correct.includes(i) && " ✓"}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                          {q.explanation && (
                            <p className="mt-1.5 line-clamp-2 text-xs text-qcm-muted dark:text-muted-foreground">
                              <b>Explanation:</b> {q.explanation}
                            </p>
                          )}
                          {q.en && <p className="mt-1 text-xs text-qcm-blue">+ English version</p>}
                          {bad && (
                            <div className="mt-2">
                              {q.errors.map((e, i) => (
                                <p key={i} className="flex items-start gap-1 text-xs font-medium text-destructive"><X className="mt-0.5 size-3 shrink-0" />{e}</p>
                              ))}
                              <pre className="mt-1.5 max-h-28 overflow-auto whitespace-pre-wrap rounded bg-black/5 p-2 text-[11px] text-foreground/80 dark:bg-white/10">{q.raw}</pre>
                            </div>
                          )}
                          {!bad && q.warnings.map((w, i) => (
                            <p key={i} className="mt-1 text-xs text-amber-700 dark:text-amber-400">{w}</p>
                          ))}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
