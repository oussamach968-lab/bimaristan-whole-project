"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Languages,
  ListChecks,
  Loader2,
  WifiOff,
  X,
} from "lucide-react";

import type { ExamQuestion } from "@/lib/exam-types";
import { formatClock } from "@/lib/exam-format";
import { cn } from "@/lib/utils";

import { T, useT } from "@/components/i18n/lang-provider";
type Props = {
  attemptId: string;
  title: string;
  remainingSeconds: number;
  questions: ExamQuestion[];
};

type SaveState = "idle" | "saving" | "offline" | "error";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function postJson(url: string, body: unknown, timeoutMs = 12000): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    return await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctl.signal,
      cache: "no-store",
    });
  } finally {
    clearTimeout(t);
  }
}

/**
 * The timed exam screen.
 *
 * Trust model: the SERVER owns the clock. This screen only displays the time
 * the server reports, re-syncs it often, and asks the server to hand the exam
 * in at zero. Nothing here can extend the exam or reveal a correct answer —
 * the browser never receives which options are right.
 */
export function ExamRunner({ attemptId, title, remainingSeconds, questions }: Props) {
  const tUi = useT();
  const router = useRouter();
  const resultHref = `/dashboard/exams/result/${attemptId}`;
  const storageKey = `bimaristan-exam-${attemptId}`;

  const [answers, setAnswers] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(questions.map((q) => [q.id, q.selected]))
  );
  const [index, setIndex] = useState(0);
  const [en, setEn] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [unsent, setUnsent] = useState(0);
  const [online, setOnline] = useState(true);
  const [submitting, setSubmitting] = useState<null | "manual" | "auto">(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(Math.ceil(remainingSeconds));
  const [banner, setBanner] = useState<string | null>(null);
  const [saveProblem, setSaveProblem] = useState<string | null>(null);

  const deadlineRef = useRef<number | null>(null); // performance.now() value at which time is up
  const pendingRef = useRef<Map<string, string[]>>(new Map());
  const inflightRef = useRef(false);
  const finishedRef = useRef(false);
  const retryRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const failuresRef = useRef(0);
  const warnedRef = useRef<{ five: boolean; one: boolean }>({ five: false, one: false });
  // Only warn about thresholds the exam actually crosses while the student is here.
  const startedWithRef = useRef(remainingSeconds);
  const autoSubmitRef = useRef(false);

  const hasEn = useMemo(
    () => questions.some((q) => q.textEn || q.options.some((o) => o.textEn)),
    [questions]
  );
  const q = questions[index];
  const answeredCount = questions.filter((x) => (answers[x.id] ?? []).length > 0).length;

  /* ------------------------------ helpers ------------------------------ */
  const goToResult = useCallback(() => {
    finishedRef.current = true;
    try {
      localStorage.removeItem(storageKey);
    } catch {
      /* storage may be blocked — nothing to clean */
    }
    router.replace(resultHref);
  }, [router, resultHref, storageKey]);

  const persistLocal = useCallback(() => {
    try {
      if (pendingRef.current.size === 0) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(pendingRef.current)));
    } catch {
      /* private mode etc. — the server copy is still the source of truth */
    }
  }, [storageKey]);

  /** Align our clock with the server's. `rtt` compensates for network delay. */
  const applyServerTime = useCallback((remaining: number, sentAt?: number) => {
    const received = performance.now();
    const oneWay = sentAt != null ? (received - sentAt) / 2 : 0;
    deadlineRef.current = received - oneWay + remaining * 1000;
  }, []);

  const resync = useCallback(async () => {
    const sentAt = performance.now();
    try {
      const res = await fetch(`/api/exam/state?attemptId=${attemptId}`, { cache: "no-store" });
      if (res.status === 401) return;
      const body = (await res.json()) as { status?: string; remainingSeconds?: number | null };
      if (body.status === "finished" || body.status === "not_found") {
        goToResult();
        return;
      }
      if (body.status === "ok" && typeof body.remainingSeconds === "number") {
        applyServerTime(body.remainingSeconds, sentAt);
      }
    } catch {
      /* offline — keep counting down with the last known deadline */
    }
  }, [attemptId, applyServerTime, goToResult]);

  /* ------------------------------ autosave ------------------------------ */
  const flush = useCallback(async () => {
    if (inflightRef.current || finishedRef.current) return;
    inflightRef.current = true;
    try {
      while (pendingRef.current.size > 0 && !finishedRef.current) {
        const [qid, ids] = pendingRef.current.entries().next().value as [string, string[]];
        setSaveState("saving");
        let res: Response;
        try {
          res = await postJson("/api/exam/answer", { attemptId, questionId: qid, optionIds: ids });
        } catch {
          failuresRef.current += 1;
          setSaveState("offline");
          scheduleRetry();
          return;
        }
        if (res.status === 401) {
          setSaveState("error");
          setSaveProblem("Your session expired. Open the site in a new tab, sign in again, then come back here — your time keeps running.");
          return;
        }
        const body = (await res.json().catch(() => null)) as { status?: string; remainingSeconds?: number } | null;
        if (!res.ok || !body) {
          failuresRef.current += 1;
          setSaveState("offline");
          scheduleRetry();
          return;
        }
        failuresRef.current = 0;
        if (body.status === "ok") {
          if (pendingRef.current.get(qid) === ids) pendingRef.current.delete(qid);
          if (typeof body.remainingSeconds === "number") applyServerTime(body.remainingSeconds);
          setSaveProblem(null);
        } else if (body.status === "finished" || body.status === "expired" || body.status === "not_found") {
          goToResult();
          return;
        } else {
          // The server refused this specific answer; retrying can never succeed.
          if (pendingRef.current.get(qid) === ids) pendingRef.current.delete(qid);
          setSaveProblem("One answer could not be saved. Please select it again.");
        }
        persistLocal();
        setUnsent(pendingRef.current.size);
      }
      if (!finishedRef.current) setSaveState(pendingRef.current.size === 0 ? "idle" : "offline");
    } finally {
      inflightRef.current = false;
      setUnsent(pendingRef.current.size);
    }
    // scheduleRetry is defined below and only reads refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptId, applyServerTime, goToResult, persistLocal]);

  function scheduleRetry() {
    if (retryRef.current) clearTimeout(retryRef.current);
    const delay = Math.min(10000, 1000 * 2 ** Math.min(failuresRef.current, 4));
    retryRef.current = setTimeout(() => {
      retryRef.current = null;
      void flush();
    }, delay);
  }

  function choose(question: ExamQuestion, optionId: string) {
    if (submitting) return;
    const current = answers[question.id] ?? [];
    let next: string[];
    if (question.multiple) {
      next = current.includes(optionId) ? current.filter((x) => x !== optionId) : [...current, optionId];
    } else {
      next = current.includes(optionId) ? [] : [optionId];
    }
    setAnswers((a) => ({ ...a, [question.id]: next }));
    pendingRef.current.set(question.id, next);
    persistLocal();
    setUnsent(pendingRef.current.size);
    void flush();
  }

  /* ------------------------------ submit ------------------------------ */
  const submit = useCallback(
    async (mode: "manual" | "auto") => {
      if (finishedRef.current) return;
      setSubmitting(mode);
      setSubmitError(null);
      setConfirmOpen(false);
      // Give pending answers a chance to reach the server first.
      const started = performance.now();
      while (pendingRef.current.size > 0 && performance.now() - started < 8000 && !finishedRef.current) {
        await flush();
        if (pendingRef.current.size > 0) await sleep(500);
      }
      for (;;) {
        if (finishedRef.current) return;
        try {
          const res = await postJson("/api/exam/submit", { attemptId }, 15000);
          const body = (await res.json().catch(() => null)) as { status?: string } | null;
          if (res.ok && body && (body.status === "ok" || body.status === "not_found")) {
            goToResult();
            return;
          }
          if (res.status === 401) {
            setSubmitError("Your session expired. Sign in again in a new tab, then press Retry.");
            setSubmitting(null);
            return;
          }
        } catch {
          /* network problem — handled below */
        }
        if (mode === "manual") {
          setSubmitError("We couldn't reach the server. Check your connection and try again. Your answers are saved.");
          setSubmitting(null);
          return;
        }
        // Time is up: keep trying quietly until the server confirms.
        await sleep(3000);
      }
    },
    [attemptId, flush, goToResult]
  );

  /* ------------------------------ effects ------------------------------ */
  // Restore unsent answers (e.g. refresh while offline), then sync the clock.
  useEffect(() => {
    deadlineRef.current = performance.now() + remainingSeconds * 1000;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const saved = JSON.parse(raw) as Record<string, unknown>;
        const merged: Record<string, string[]> = {};
        for (const question of questions) {
          const ids = saved[question.id];
          if (!Array.isArray(ids)) continue;
          const valid = ids.filter((x): x is string => typeof x === "string" && question.options.some((o) => o.id === x));
          if (ids.length !== valid.length) continue;
          merged[question.id] = valid;
          pendingRef.current.set(question.id, valid);
        }
        if (Object.keys(merged).length > 0) {
          setAnswers((a) => ({ ...a, ...merged }));
          setUnsent(pendingRef.current.size);
          void flush();
        }
      }
    } catch {
      /* ignore broken local data */
    }
    void resync();
    setOnline(typeof navigator === "undefined" ? true : navigator.onLine);
    return () => {
      if (retryRef.current) clearTimeout(retryRef.current);
    };
    // run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Countdown (display only).
  useEffect(() => {
    const tick = () => {
      if (deadlineRef.current == null) return;
      const left = Math.max(0, Math.ceil((deadlineRef.current - performance.now()) / 1000));
      setSecondsLeft(left);
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, []);

  // Warnings + automatic hand-in at zero.
  useEffect(() => {
    if (secondsLeft <= 0) {
      if (!autoSubmitRef.current) {
        autoSubmitRef.current = true;
        setBanner("Time is up — handing in your exam…");
        void submit("auto");
      }
      return;
    }
    if (secondsLeft <= 60 && !warnedRef.current.one) {
      warnedRef.current.one = true;
      warnedRef.current.five = true;
      if (startedWithRef.current > 60) {
        setBanner("Less than 1 minute left. Your exam is handed in automatically when the time ends.");
      }
    } else if (secondsLeft <= 300 && !warnedRef.current.five) {
      warnedRef.current.five = true;
      if (startedWithRef.current > 300) setBanner("5 minutes left.");
    }
  }, [secondsLeft, submit]);

  // Connection + tab visibility.
  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      failuresRef.current = 0;
      void resync();
      void flush();
    };
    const onOffline = () => setOnline(false);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void resync();
        void flush();
      }
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisible);
    const id = setInterval(() => void resync(), 60000); // gentle drift correction
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(id);
    };
  }, [resync, flush]);

  // Esc closes the confirm dialog.
  useEffect(() => {
    if (!confirmOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setConfirmOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmOpen]);

  /* ------------------------------ render ------------------------------ */
  const urgent = secondsLeft <= 60;
  const soon = secondsLeft <= 300;
  const offlineNow = !online || saveState === "offline";
  const unanswered = questions.map((x, i) => ({ x, i })).filter(({ x }) => (answers[x.id] ?? []).length === 0);
  const text = (fr: string, enText: string | null) => (en && enText ? enText : fr);

  if (!q) {
    return (
      <div className="mx-auto max-w-md p-8 text-center text-qcm-muted dark:text-muted-foreground"><T>This exam has no questions.</T></div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-surface dark:bg-background">
      {/* ---------------------------- header ---------------------------- */}
      <header className="hairline sticky top-0 z-20 border-b bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-medium text-ink dark:text-foreground sm:text-base"><T>{title}</T></h1>
            <p className="text-xs text-qcm-muted dark:text-muted-foreground" aria-live="polite">
              {saveProblem ? (
                <span className="text-qcm-danger"><T>{saveProblem}</T></span>
              ) : offlineNow ? (
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                  <WifiOff className="size-3" aria-hidden /> <T>Offline — </T>{unsent || <T>{"some"}</T>} <T>answer</T><T>{unsent === 1 ? "" : "s"}</T> <T>waiting to send</T>
                </span>
              ) : saveState === "saving" || unsent > 0 ? (
                <span className="inline-flex items-center gap-1">
                  <Loader2 className="size-3 animate-spin" aria-hidden /> <T>Saving…</T>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="size-3 text-positive" aria-hidden /> <T>All answers saved</T>
                </span>
              )}
            </p>
          </div>

          {hasEn ? (
            <button
              type="button"
              onClick={() => setEn((v) => !v)}
              aria-pressed={en}
              className="inline-flex h-9 items-center gap-1.5 rounded-btn border border-qcm-line px-3 text-xs font-medium text-ink hover:bg-tint dark:border-white/15 dark:text-foreground"
            >
              <Languages className="size-4" aria-hidden /> {en ? <T>{"EN"}</T> : <T>{"FR"}</T>}
            </button>
          ) : null}

          <div
            role="timer"
            aria-label={`Time left ${formatClock(secondsLeft)}`}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-btn px-3 font-mono text-sm font-semibold tabular-nums",
              urgent
                ? "bg-qcm-danger text-white"
                : soon
                  ? "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200"
                  : "bg-tint text-primary"
            )}
          >
            <Clock className="size-4" aria-hidden />
            <T>{formatClock(secondsLeft)}</T>
          </div>

          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            disabled={submitting !== null}
            className="hidden h-9 items-center rounded-btn bg-primary px-4 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60 sm:inline-flex"
          >
            <T>Submit</T>
          </button>
        </div>
        {banner ? (
          <div
            role="status"
            aria-live="assertive"
            className={cn(
              "flex items-center gap-2 px-4 py-2 text-sm sm:px-6",
              urgent ? "bg-qcm-danger/10 text-qcm-danger" : "bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"
            )}
          >
            <AlertTriangle className="size-4 shrink-0" aria-hidden />
            <span className="flex-1"><T>{banner}</T></span>
            {secondsLeft > 0 ? (
              <button type="button" aria-label={tUi("Dismiss")} onClick={() => setBanner(null)} className="rounded p-1 hover:bg-black/5">
                <X className="size-4" />
              </button>
            ) : null}
          </div>
        ) : null}
        {offlineNow ? (
          <div role="status" className="flex items-center gap-2 bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200 sm:px-6">
            <WifiOff className="size-4 shrink-0" aria-hidden />
            <T>Connection lost. Keep answering — your choices are kept on this device and sent automatically when you&apos;re back online. The timer keeps running.</T>
          </div>
        ) : null}
      </header>

      {/* ---------------------------- body ---------------------------- */}
      <div className="mx-auto flex w-full max-w-6xl flex-1 gap-6 px-4 py-5 sm:px-6">
        <main className="min-w-0 flex-1">
          <section className="hairline rounded-card border bg-card p-5 shadow-card sm:p-7" aria-labelledby="q-title">
            <p className="text-xs font-medium uppercase tracking-wide text-qcm-muted dark:text-muted-foreground">
              <T>Question </T>{index + 1} <T>of </T>{questions.length}
              {q.multiple ? <T>{" · select all that apply"}</T> : ""}
            </p>
            <h2 id="q-title" className="mt-2 whitespace-pre-wrap text-base font-medium leading-relaxed text-ink dark:text-foreground sm:text-lg">
              {text(q.text, q.textEn)}
            </h2>
            {q.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={q.imageUrl} alt="" className="mt-4 max-h-96 w-full rounded-card object-contain" />
            ) : null}

            <div
              role={q.multiple ? "group" : "radiogroup"}
              aria-labelledby="q-title"
              className="mt-5 space-y-2.5"
            >
              {q.options.map((o, i) => {
                const picked = (answers[q.id] ?? []).includes(o.id);
                return (
                  <button
                    key={o.id}
                    type="button"
                    role={q.multiple ? "checkbox" : "radio"}
                    aria-checked={picked}
                    onClick={() => choose(q, o.id)}
                    disabled={submitting !== null}
                    className={cn(
                      "flex w-full items-start gap-3 rounded-card border p-3.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:text-base",
                      picked
                        ? "border-primary bg-tint text-ink dark:text-foreground"
                        : "border-qcm-line bg-card text-ink hover:bg-tint/60 dark:border-white/15 dark:text-foreground"
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "mt-0.5 flex size-6 shrink-0 items-center justify-center text-xs font-semibold",
                        q.multiple ? "rounded-md border" : "rounded-full border",
                        picked ? "border-primary bg-primary text-white" : "border-qcm-line text-qcm-muted dark:border-white/25 dark:text-muted-foreground"
                      )}
                    >
                      <T>{String.fromCharCode(65 + i)}</T>
                    </span>
                    <span className="min-w-0 flex-1 whitespace-pre-wrap">{text(o.text, o.textEn)}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="mt-4 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              disabled={index === 0}
              className="inline-flex h-10 items-center gap-1.5 rounded-btn border border-qcm-line px-4 text-sm font-medium text-ink hover:bg-tint disabled:opacity-40 dark:border-white/15 dark:text-foreground"
            >
              <ChevronLeft className="size-4" aria-hidden /> <T>Previous</T>
            </button>
            <button
              type="button"
              onClick={() => setNavOpen((v) => !v)}
              className="inline-flex h-10 items-center gap-1.5 rounded-btn border border-qcm-line px-3 text-sm text-ink hover:bg-tint dark:border-white/15 dark:text-foreground lg:hidden"
              aria-expanded={navOpen}
            >
              <ListChecks className="size-4" aria-hidden /> {answeredCount}/{questions.length}
            </button>
            {index < questions.length - 1 ? (
              <button
                type="button"
                onClick={() => setIndex((i) => Math.min(questions.length - 1, i + 1))}
                className="inline-flex h-10 items-center gap-1.5 rounded-btn bg-primary px-4 text-sm font-medium text-white hover:opacity-90"
              >
                <T>Next </T><ChevronRight className="size-4" aria-hidden />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                disabled={submitting !== null}
                className="inline-flex h-10 items-center rounded-btn bg-primary px-4 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
              >
                <T>Review &amp; submit</T>
              </button>
            )}
          </div>

          {/* mobile question grid */}
          {navOpen ? (
            <div className="hairline mt-4 rounded-card border bg-card p-4 shadow-card lg:hidden">
              <QuestionGrid questions={questions} answers={answers} index={index} onPick={(i) => { setIndex(i); setNavOpen(false); }} />
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            disabled={submitting !== null}
            className="mt-4 inline-flex h-10 w-full items-center justify-center rounded-btn border border-primary text-sm font-medium text-primary hover:bg-tint disabled:opacity-60 sm:hidden"
          >
            <T>Submit exam</T>
          </button>
        </main>

        {/* desktop question grid */}
        <aside className="hidden w-64 shrink-0 lg:block" aria-label={tUi("Questions")}>
          <div className="hairline sticky top-24 rounded-card border bg-card p-4 shadow-card">
            <p className="mb-3 text-sm font-medium text-ink dark:text-foreground">
              <T>Questions </T><span className="text-qcm-muted dark:text-muted-foreground">· {answeredCount}/{questions.length} <T>answered</T></span>
            </p>
            <QuestionGrid questions={questions} answers={answers} index={index} onPick={setIndex} />
          </div>
        </aside>
      </div>

      {/* --------------------------- confirm dialog --------------------------- */}
      {confirmOpen ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center" onClick={() => setConfirmOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-card bg-card p-6 shadow-card"
          >
            <h2 id="confirm-title" className="text-lg font-medium text-ink dark:text-foreground">
              <T>Submit your exam?</T>
            </h2>
            <p className="mt-2 text-sm text-qcm-muted dark:text-muted-foreground">
              <T>You answered </T>{answeredCount} <T>of </T>{questions.length} <T>questions. Once you submit you can&apos;t change your answers.</T>
            </p>
            {unanswered.length > 0 ? (
              <div className="mt-3 rounded-card bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                <p className="font-medium">{unanswered.length} <T>unanswered:</T></p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {unanswered.slice(0, 60).map(({ i }) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => { setIndex(i); setConfirmOpen(false); }}
                      className="h-7 min-w-7 rounded-md bg-white px-1.5 text-xs font-medium text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100"
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {unsent > 0 ? (
              <p className="mt-3 text-sm text-amber-700 dark:text-amber-300">
                {unsent} <T>answer</T>{unsent === 1 ? <T>{" is"}</T> : <T>{"s are"}</T>} <T>still being sent; we&apos;ll finish that first.</T>
              </p>
            ) : null}
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                autoFocus
                onClick={() => setConfirmOpen(false)}
                className="inline-flex h-10 items-center justify-center rounded-btn border border-qcm-line px-4 text-sm font-medium text-ink hover:bg-tint dark:border-white/15 dark:text-foreground"
              >
                <T>Keep working</T>
              </button>
              <button
                type="button"
                onClick={() => void submit("manual")}
                className="inline-flex h-10 items-center justify-center rounded-btn bg-primary px-4 text-sm font-medium text-white hover:opacity-90"
              >
                <T>Submit exam</T>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* ----------------------- submitting / error overlay ----------------------- */}
      {submitting || submitError ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" role="alertdialog" aria-live="assertive" aria-label={tUi("Submitting")}>
          <div className="w-full max-w-sm rounded-card bg-card p-6 text-center shadow-card">
            {submitError ? (
              <>
                <AlertTriangle className="mx-auto size-8 text-qcm-danger" aria-hidden />
                <p className="mt-3 text-sm text-ink dark:text-foreground"><T>{submitError}</T></p>
                <div className="mt-4 flex justify-center gap-2">
                  <button type="button" onClick={() => setSubmitError(null)} className="h-10 rounded-btn border border-qcm-line px-4 text-sm dark:border-white/15">
                    <T>Back to exam</T>
                  </button>
                  <button type="button" onClick={() => void submit("manual")} className="h-10 rounded-btn bg-primary px-4 text-sm font-medium text-white">
                    <T>Retry</T>
                  </button>
                </div>
              </>
            ) : (
              <>
                <Loader2 className="mx-auto size-8 animate-spin text-primary" aria-hidden />
                <p className="mt-3 text-sm text-ink dark:text-foreground">
                  {submitting === "auto" ? <T>{"Time is up. Handing in your exam…"}</T> : <T>{"Submitting your exam…"}</T>}
                </p>
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function QuestionGrid({
  questions,
  answers,
  index,
  onPick,
}: {
  questions: ExamQuestion[];
  answers: Record<string, string[]>;
  index: number;
  onPick: (i: number) => void;
}) {
  return (
    <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8 lg:grid-cols-5">
      {questions.map((x, i) => {
        const answered = (answers[x.id] ?? []).length > 0;
        return (
          <button
            key={x.id}
            type="button"
            onClick={() => onPick(i)}
            aria-label={`Question ${i + 1}, ${answered ? "answered" : "not answered"}${i === index ? ", current" : ""}`}
            aria-current={i === index ? "true" : undefined}
            className={cn(
              "h-9 rounded-md text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              answered
                ? "bg-primary text-white"
                : "border border-qcm-line bg-card text-ink dark:border-white/20 dark:text-foreground",
              i === index && "ring-2 ring-offset-1 ring-ink dark:ring-foreground"
            )}
          >
            {i + 1}
          </button>
        );
      })}
    </div>
  );
}
