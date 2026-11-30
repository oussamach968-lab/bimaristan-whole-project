"use client";

import { ProtectedVideo } from "@/components/dashboard/courses/protected-video";
import { PdfReader } from "@/components/dashboard/courses/pdf-reader";
import { useState, useTransition } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  BookOpenText,
  FileText,
  Film,
  ListChecks,
  Lock,
  PartyPopper,
  RotateCcw,
  Type,
  X,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { LETTERS, prettySize } from "@/lib/lesson-format";
import type { PlayerLesson, PlayerSection } from "@/lib/enrollment-loader";
import { setLessonComplete } from "@/app/(app)/dashboard/courses/progress-actions";
import { submitLessonQuiz, type QuizResult } from "@/app/(app)/dashboard/courses/lesson-quiz-actions";

import { T, useT } from "@/components/i18n/lang-provider";
export function CoursePlayer({
  title,
  sections,
  completedIds = [],
  canTrack = false,
  initialLessonId = null,
  watermark = null,
  canDownload = false,
}: {
  title: string;
  sections: PlayerSection[];
  /** Lessons the student already completed. */
  completedIds?: string[];
  /** True when the student is enrolled (progress can be saved). */
  canTrack?: boolean;
  /** Open this lesson first (e.g. the instructor's "see it as a student" link). */
  initialLessonId?: string | null;
  /** The student's email, shown over videos and PDFs. */
  watermark?: string | null;
  /** The course's instructor / an admin may download the original PDFs. */
  canDownload?: boolean;
}) {
  const tUi = useT();
  const all = sections.flatMap((s) => s.lessons);
  const [done, setDone] = useState<Set<string>>(() => new Set(completedIds));
  // Resume where the student stopped: first unlocked lesson not yet completed.
  const [activeId, setActiveId] = useState<string | null>(() => {
    const open = all.filter((l) => !l.locked);
    if (initialLessonId && open.some((l) => l.id === initialLessonId)) return initialLessonId;
    return (open.find((l) => !completedIds.includes(l.id)) ?? open[0] ?? null)?.id ?? null;
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const active = all.find((l) => l.id === activeId) ?? null;
  const total = all.length;
  const doneCount = all.filter((l) => done.has(l.id)).length;
  const percent = total ? Math.round((100 * doneCount) / total) : 0;
  const finished = canTrack && total > 0 && doneCount >= total;
  const position = active ? all.findIndex((l) => l.id === active.id) + 1 : 0;

  function nextOpenAfter(id: string) {
    const i = all.findIndex((l) => l.id === id);
    return all.slice(i + 1).find((l) => !l.locked) ?? null;
  }

  function open(id: string) {
    setActiveId(id);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function mark(lessonId: string, value: boolean, goNext: boolean) {
    setError(null);
    const before = done;
    const next = new Set(done);
    if (value) next.add(lessonId);
    else next.delete(lessonId);
    setDone(next);
    if (goNext) {
      const n = nextOpenAfter(lessonId);
      if (n) open(n.id);
    }
    startTransition(async () => {
      const res = await setLessonComplete(lessonId, value);
      if (!res.ok) {
        setDone(before);
        setError(res.error);
      }
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start xl:grid-cols-[minmax(0,1fr)_340px]">
      {/* ------------------------------ lesson ------------------------------ */}
      <div className="min-w-0 space-y-4">
        {finished && (
          <div
            data-testid="course-complete-banner"
            className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
          >
            <PartyPopper className="size-5 shrink-0" aria-hidden />
            <span>
              <strong className="font-semibold"><T>Course completed.</T></strong> <T>You finished every lesson. You can still revisit any of them.</T>
            </span>
          </div>
        )}
        {error && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            <T>{error}</T>
          </p>
        )}

        {!active ? (
          <div className="rounded-xl border border-qcm-line bg-card p-6 dark:border-white/10">
            <p className="text-qcm-muted dark:text-muted-foreground"><T>Select a lesson to begin.</T></p>
          </div>
        ) : active.locked ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-qcm-line bg-card py-20 text-center dark:border-white/10">
            <Lock className="size-10 text-qcm-muted dark:text-muted-foreground" />
            <p className="mt-4 font-medium text-foreground"><T>This lesson is locked</T></p>
            <p className="mt-1 text-sm text-qcm-muted dark:text-muted-foreground"><T>Enroll to unlock all lessons.</T></p>
          </div>
        ) : (
          <>
            {/* title + progress buttons */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-[14rem] flex-1">
                <p className="text-xs font-medium uppercase tracking-wide text-qcm-muted dark:text-muted-foreground">
                  <T>Lesson </T>{position} <T>of </T>{total}
                </p>
                <h2 className="mt-0.5 break-words text-xl font-semibold text-foreground"><T>{active.title}</T></h2>
              </div>
              {canTrack && (
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  {done.has(active.id) ? (
                    <>
                      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-400" data-testid="lesson-done-label">
                        <CheckCircle2 className="size-4" aria-hidden /> <T>Completed</T>
                      </span>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => mark(active.id, false, false)}
                        data-testid="undo-btn"
                        className="rounded-lg border border-qcm-line px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-qcm-tintbg disabled:opacity-60 dark:border-white/15 dark:hover:bg-white/5"
                      >
                        <T>Mark as not done</T>
                      </button>
                      {nextOpenAfter(active.id) && (
                        <button
                          type="button"
                          onClick={() => open(nextOpenAfter(active.id)!.id)}
                          data-testid="next-btn"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-qcm-blue px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-qcm-blue/90"
                        >
                          <T>Next lesson </T><ArrowRight className="size-4" aria-hidden />
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => mark(active.id, true, true)}
                        data-testid="complete-next-btn"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-qcm-blue px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-qcm-blue/90 disabled:opacity-60"
                      >
                        <CheckCircle2 className="size-4" aria-hidden />
                        {nextOpenAfter(active.id) ? <T>{"Complete & next"}</T> : <T>{"Mark as complete"}</T>}
                      </button>
                      {nextOpenAfter(active.id) && (
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => mark(active.id, true, false)}
                          data-testid="complete-btn"
                          className="rounded-lg border border-qcm-line px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-qcm-tintbg disabled:opacity-60 dark:border-white/15 dark:hover:bg-white/5"
                        >
                          <T>Mark as complete</T>
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            <LessonContent key={active.id} lesson={active} watermark={watermark} canDownload={canDownload} />
          </>
        )}
      </div>

      {/* --------------------------- course content --------------------------- */}
      <aside className="rounded-xl border border-qcm-line bg-card lg:sticky lg:top-4 dark:border-white/10" data-testid="course-content">
        <div className="border-b border-qcm-line p-4 dark:border-white/10">
          <p className="text-xs font-medium uppercase tracking-wide text-qcm-muted dark:text-muted-foreground"><T>Course content</T></p>
          <p className="mt-0.5 font-semibold text-foreground"><T>{title}</T></p>
          {canTrack && total > 0 && (
            <div className="mt-3" data-testid="player-progress">
              <div className="flex items-center justify-between text-xs text-qcm-muted dark:text-muted-foreground">
                <span data-testid="player-count">
                  {doneCount} <T>of </T>{total} <T>lessons</T>
                </span>
                <span className="font-semibold text-foreground" data-testid="player-percent">{percent}%</span>
              </div>
              <div
                className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#d3e4fe]/40 dark:bg-white/10"
                role="progressbar"
                aria-valuenow={percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={tUi("Course progress")}
              >
                <div className={cn("h-full rounded-full transition-all", finished ? "bg-emerald-600" : "bg-qcm-blue")} style={{ width: `${percent}%` }} />
              </div>
            </div>
          )}
        </div>
        <div className="max-h-[70vh] overflow-y-auto">
          {sections.map((s, i) => (
            <div key={s.id}>
              <p className="bg-black/[0.03] px-4 py-2 text-xs font-semibold uppercase tracking-wide text-qcm-muted dark:bg-white/5 dark:text-muted-foreground">
                <T>Section </T>{i + 1}: <T>{s.title}</T>
              </p>
              <ul>
                {s.lessons.map((l) => {
                  const isDone = done.has(l.id);
                  return (
                    <li key={l.id}>
                      <button
                        disabled={l.locked}
                        onClick={() => open(l.id)}
                        data-done={isDone ? "1" : "0"}
                        data-testid="lesson-item"
                        aria-current={l.id === activeId ? "true" : undefined}
                        className={cn(
                          "flex w-full items-start gap-3 border-l-4 px-4 py-3 text-left text-sm transition-colors",
                          l.id === activeId
                            ? "border-qcm-blue bg-qcm-tintbg text-qcm-blue dark:bg-tint"
                            : "border-transparent text-foreground hover:bg-qcm-tintbg dark:hover:bg-white/5",
                          l.locked && "cursor-not-allowed opacity-50"
                        )}
                      >
                        {isDone ? (
                          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-label={tUi("Completed")} data-testid="lesson-check" />
                        ) : l.locked ? (
                          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
                        ) : (
                          <span className="mt-0.5 size-4 shrink-0 rounded-full border-2 border-current opacity-40" aria-hidden />
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block break-words"><T>{l.title}</T></span>
                          <span className="mt-1 flex flex-wrap items-center gap-2 text-qcm-muted dark:text-muted-foreground" aria-hidden>
                            {l.has.video && <Film className="size-3.5" />}
                            {l.has.text && <Type className="size-3.5" />}
                            {l.has.files > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[11px]">
                                <FileText className="size-3.5" />
                                {l.has.files}
                              </span>
                            )}
                            {l.has.quiz > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[11px]">
                                <ListChecks className="size-3.5" />
                                {l.has.quiz}
                              </span>
                            )}
                          </span>
                        </span>
                        {l.isFreePreview && <span className="shrink-0 text-xs text-qcm-teal"><T>preview</T></span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}

/* --------------------------------- lesson body --------------------------------- */

type Tab = "text" | "files" | "quiz";

function LessonContent({ lesson, watermark, canDownload }: { lesson: PlayerLesson; watermark: string | null; canDownload: boolean }) {
  const tUi = useT();
  const tabs: { key: Tab; label: string; Icon: typeof Type }[] = [];
  if (lesson.body?.trim()) tabs.push({ key: "text", label: "Lesson", Icon: Type });
  if (lesson.files.length) tabs.push({ key: "files", label: `Files (${lesson.files.length})`, Icon: FileText });
  if (lesson.quiz.length) tabs.push({ key: "quiz", label: `Quiz (${lesson.quiz.length})`, Icon: ListChecks });
  const [tab, setTab] = useState<Tab | null>(tabs[0]?.key ?? null);
  // old lessons: a single PDF link / text saved the old way
  const legacyPdf = lesson.contentType === "pdf" && lesson.contentUrl && lesson.files.length === 0 ? lesson.contentUrl : null;

  if (!lesson.videoUrl && tabs.length === 0 && !legacyPdf) {
    return (
      <div className="rounded-xl border border-dashed border-qcm-line p-8 text-center text-sm text-qcm-muted dark:border-white/15 dark:text-muted-foreground" data-testid="lesson-empty">
        <T>This lesson has no content yet.</T>
      </div>
    );
  }

  return (
    <>
      {lesson.videoUrl && <ProtectedVideo src={lesson.videoUrl} title={lesson.title} watermark={watermark} />}

      {legacyPdf && (
        <a
          href={legacyPdf}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-lg bg-qcm-blue px-5 py-3 text-sm font-medium text-white hover:bg-qcm-blue/90"
        >
          <FileText className="size-4" /> <T>Open PDF</T>
        </a>
      )}

      {tabs.length > 0 && (
        <div className="rounded-xl border border-qcm-line bg-card dark:border-white/10">
          <div role="tablist" aria-label={tUi("Lesson materials")} className="flex overflow-x-auto border-b border-qcm-line dark:border-white/10">
            {tabs.map((t) => (
              <button
                key={t.key}
                role="tab"
                type="button"
                aria-selected={tab === t.key}
                data-testid={`lesson-tab-${t.key}`}
                onClick={() => setTab(t.key)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 border-b-2 px-4 py-3 text-sm font-semibold transition-colors sm:flex-1 sm:justify-center",
                  tab === t.key ? "border-qcm-blue text-qcm-blue" : "border-transparent text-qcm-muted hover:text-foreground dark:text-muted-foreground"
                )}
              >
                <t.Icon className="size-4" aria-hidden /> <T>{t.label}</T>
              </button>
            ))}
          </div>
          <div className="p-4 sm:p-5" role="tabpanel">
            {tab === "text" && (
              <div className="whitespace-pre-line break-words text-[15px] leading-relaxed text-foreground/90" data-testid="lesson-text">
                {lesson.body}
              </div>
            )}
            {tab === "files" && <FilesPanel files={lesson.files} watermark={watermark} canDownload={canDownload} />}
            {tab === "quiz" && <QuizPanel lessonId={lesson.id} quiz={lesson.quiz} last={lesson.lastQuiz} />}
          </div>
        </div>
      )}
    </>
  );
}

function FilesPanel({ files, watermark, canDownload }: { files: PlayerLesson["files"]; watermark: string | null; canDownload: boolean }) {
  const [reading, setReading] = useState<{ id: string; name: string } | null>(null);
  return (
    <>
      <ul className="space-y-3" data-testid="lesson-files">
        {files.map((f) => {
          const href = `/dashboard/courses/lesson-file/${f.id}`;
          return (
            <li key={f.id} className="rounded-xl border border-qcm-line dark:border-white/10" data-testid="lesson-file">
              <div className="flex flex-wrap items-center gap-3 p-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 dark:bg-red-500/10">
                  <FileText className="size-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-semibold text-foreground"><T>{f.name}</T></p>
                  <p className="text-xs text-qcm-muted dark:text-muted-foreground">
                    <T>{f.sizeBytes ? `${prettySize(f.sizeBytes)} · ` : ""}</T><T>highlight and write notes on it</T>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-sm font-semibold">
                  <button
                    type="button"
                    onClick={() => setReading({ id: f.id, name: f.name })}
                    className="inline-flex items-center gap-1 rounded-lg bg-qcm-blue px-3 py-1.5 text-white hover:bg-qcm-blue/90"
                    data-testid="file-read"
                  >
                    <BookOpenText className="size-4" aria-hidden /> <T>Read</T>
                  </button>
                  {canDownload && (
                    <a href={`${href}?download=1`} className="inline-flex items-center gap-1 text-qcm-blue" data-testid="file-download">
                      <Download className="size-4" aria-hidden /> <T>Original</T>
                    </a>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {reading && <PdfReader fileId={reading.id} name={reading.name} watermark={watermark} onClose={() => setReading(null)} />}
    </>
  );
}

function QuizPanel({ lessonId, quiz, last }: { lessonId: string; quiz: PlayerLesson["quiz"]; last: PlayerLesson["lastQuiz"] }) {
  const tUi = useT();
  const [answers, setAnswers] = useState<Record<string, number[]>>({});
  const [result, setResult] = useState<Extract<QuizResult, { ok: true }> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [previous, setPrevious] = useState(last);
  const byId = new Map(result?.results.map((r) => [r.id, r]) ?? []);
  const answered = quiz.filter((q) => (answers[q.id] ?? []).length > 0).length;

  function toggle(qid: string, i: number) {
    if (result) return;
    const cur = new Set(answers[qid] ?? []);
    if (cur.has(i)) cur.delete(i);
    else cur.add(i);
    setAnswers({ ...answers, [qid]: [...cur] });
  }

  return (
    <div data-testid="lesson-quiz">
      {result ? (
        <div
          className={cn(
            "mb-4 flex flex-wrap items-center gap-3 rounded-xl px-4 py-3",
            result.score === result.total ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200" : "bg-qcm-tintbg text-foreground dark:bg-tint"
          )}
          data-testid="quiz-score"
        >
          <p className="text-lg font-bold">
            {result.score} / {result.total}
          </p>
          <p className="text-sm">{result.score === result.total ? <T>{"Perfect, well done!"}</T> : <T>{"Read the corrections below, then try again."}</T>}</p>
          <button
            type="button"
            onClick={() => {
              setPrevious({ score: result.score, total: result.total });
              setResult(null);
              setAnswers({});
            }}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-qcm-line bg-card px-3 py-1.5 text-sm font-semibold text-foreground dark:border-white/15"
            data-testid="quiz-retry"
          >
            <RotateCcw className="size-4" aria-hidden /> <T>Try again</T>
          </button>
        </div>
      ) : (
        <p className="mb-4 text-sm text-qcm-muted dark:text-muted-foreground">
          <T>Tick every correct answer (there can be more than one).</T>
          {previous ? <span data-testid="quiz-last"> <T>Your last score: </T>{previous.score} / {previous.total}.</span> : null}
        </p>
      )}

      <ol className="space-y-5">
        {quiz.map((q, n) => {
          const r = byId.get(q.id);
          const chosen = new Set(answers[q.id] ?? []);
          return (
            <li key={q.id} data-testid="quiz-q">
              <p className="flex gap-2 font-semibold text-foreground">
                <span className="shrink-0">{n + 1}.</span>
                <span className="min-w-0 whitespace-pre-line break-words">{q.question}</span>
                {r && (r.right ? <Check className="size-5 shrink-0 text-emerald-600" aria-label={tUi("right")} /> : <X className="size-5 shrink-0 text-red-600" aria-label={tUi("wrong")} />)}
              </p>
              <ul className="mt-2 space-y-2">
                {q.options.map((o, i) => {
                  const isCorrect = r?.correct.includes(i);
                  const isChosen = r ? r.chosen.includes(i) : chosen.has(i);
                  return (
                    <li key={i}>
                      <button
                        type="button"
                        onClick={() => toggle(q.id, i)}
                        aria-pressed={isChosen}
                        disabled={!!r}
                        data-testid="quiz-option"
                        className={cn(
                          "flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors",
                          !r && (isChosen ? "border-qcm-blue bg-qcm-tintbg dark:bg-tint" : "border-qcm-line hover:bg-qcm-tintbg dark:border-white/15 dark:hover:bg-white/5"),
                          r && isCorrect && "border-emerald-500 bg-emerald-50 dark:bg-emerald-500/10",
                          r && !isCorrect && isChosen && "border-red-500 bg-red-50 dark:bg-red-500/10",
                          r && !isCorrect && !isChosen && "border-qcm-line opacity-70 dark:border-white/15"
                        )}
                      >
                        <span
                          className={cn(
                            "flex size-6 shrink-0 items-center justify-center rounded-md border text-xs font-bold",
                            isChosen ? "border-qcm-blue bg-qcm-blue text-white" : "border-qcm-line text-foreground dark:border-white/20"
                          )}
                        >
                          {LETTERS[i]}
                        </span>
                        <span className="min-w-0 flex-1 break-words text-foreground"><T>{o}</T></span>
                        {r && isCorrect && <Check className="size-4 shrink-0 text-emerald-600" aria-label={tUi("correct answer")} />}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {r?.explanation && (
                <p className="mt-2 whitespace-pre-line break-words rounded-lg bg-qcm-tintbg p-3 text-sm text-foreground dark:bg-tint" data-testid="quiz-explanation">
                  <span className="font-semibold"><T>Explanation: </T></span>
                  {r.explanation}
                </p>
              )}
            </li>
          );
        })}
      </ol>

      {error && <p className="mt-4 text-sm font-medium text-red-700 dark:text-red-300" role="alert"><T>{error}</T></p>}
      {!result && (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={pending || answered === 0}
            onClick={() => {
              setError(null);
              start(async () => {
                const res = await submitLessonQuiz(lessonId, answers);
                if (res.ok) setResult(res);
                else setError(res.error);
              });
            }}
            className="rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60"
            data-testid="quiz-submit"
          >
            {pending ? <T>{"Checking…"}</T> : <T>{"Submit answers"}</T>}
          </button>
          <span className="text-xs text-qcm-muted dark:text-muted-foreground">
            {answered} <T>of </T>{quiz.length} <T>answered</T>
          </span>
        </div>
      )}
    </div>
  );
}
