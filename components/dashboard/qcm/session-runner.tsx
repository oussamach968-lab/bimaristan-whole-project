"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Flag, Keyboard, Strikethrough, Timer, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { QuestionNote } from "@/components/dashboard/qcm/question-note";
import { FlagQuestion } from "@/components/dashboard/qcm/flag-question";
import { BookmarkButton } from "@/components/dashboard/qcm/bookmark-button";
import { bookmarkedAmong, setBookmark } from "@/app/(app)/dashboard/bookmarks/actions";
import { AddQuestionCard } from "@/components/flashcards/add-question-card";
import type { LoadedSession } from "@/lib/qcm-loader";
import { estimateMinutes, type SessionMode, type QuestionOrder } from "@/lib/qcm-data";
import { submitAttempt, type SubmitResult } from "@/app/(app)/dashboard/qcm/session/actions";
import { gradeQuestion, type QuestionGrade } from "@/lib/qcm-grading";
import { toTwenty } from "@/lib/score-format";
import type { QuestionSuccessMap } from "@/lib/question-stats";
import type { DraftState } from "@/lib/qcm-revision";

import { T, useT } from "@/components/i18n/lang-provider";
const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];
const LANG_KEY = "bimaristan:qcm-lang";

/** FR | EN switch. The student can flip it at any moment while answering. */
function LangToggle({ en, onChange }: { en: boolean; onChange: (en: boolean) => void }) {
  const tUi = useT();
  const seg = (active: boolean) =>
    cn(
      "px-3 py-1 text-xs font-bold transition-colors",
      active
        ? "bg-black text-white dark:bg-foreground dark:text-background"
        : "text-qcm-muted hover:bg-black/5 dark:text-muted-foreground dark:hover:bg-white/10"
    );
  return (
    <div role="group" aria-label={tUi("Question language")} className="inline-flex overflow-hidden rounded-full border border-qcm-line dark:border-white/20">
      <button type="button" aria-pressed={!en} onClick={() => onChange(false)} className={seg(!en)}><T>FR</T></button>
      <button type="button" aria-pressed={en} onClick={() => onChange(true)} className={seg(en)}><T>EN</T></button>
    </div>
  );
}

/** "1:05:09" above one hour, "05:09" below. */
function formatClock(totalSeconds: number): string {
  const t = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = t % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

type QState = { picks: Set<string>; checked: boolean };

/** "62% of students got this right" (only shown once enough students answered). */
function SuccessChip({ stat, className }: { stat: { pct: number; students: number } | undefined; className?: string }) {
  if (!stat) return null;
  const tone =
    stat.pct < 40
      ? "bg-qcm-danger/10 text-qcm-danger"
      : stat.pct < 70
      ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
      : "bg-qcm-teal/10 text-qcm-teal";
  return (
    <p
      data-testid="success-rate"
      className={cn("inline-flex w-fit max-w-full flex-wrap items-center gap-x-2 rounded-full px-3 py-1 text-xs font-semibold", tone, className)}
    >
      <span>{stat.pct}<T>% of students got this right</T></span>
      <span className="font-medium opacity-70">· {stat.students} <T>students</T></span>
    </p>
  );
}

/** Figma 87:808 — active QCM session. Faithful layout + real data.
 *  - mode "basic": Check reveals correct/wrong + explanation immediately.
 *  - mode "exam":  answers are hidden until the whole session is finished.
 *  - order "random": questions are shuffled once at the start. */
export function SessionRunner({
  session,
  mode = "exam",
  order = "regular",
  lang = "auto",
  draft = null,
  resume = null,
}: {
  session: LoadedSession;
  mode?: SessionMode;
  order?: QuestionOrder;
  lang?: "auto" | "fr" | "en";
  /** Saves progress so the student can resume later (title shown on the "Resume" card). */
  draft?: { title: string; query: string } | null;
  /** Continue a saved session exactly where the student stopped. */
  resume?: DraftState | null;
}) {
  const tUi = useT();
  const router = useRouter();

  // Shuffle once (stable across re-renders) when order is random.
  // A resumed session keeps the order it was saved in.
  const [questions] = useState(() => {
    if (order !== "random" || resume) return session.questions;
    const arr = [...session.questions];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  });
  const total = questions.length;

  const [current, setCurrent] = useState(() => {
    if (!resume?.currentId) return 0;
    return Math.max(0, questions.findIndex((x) => x.id === resume.currentId));
  });
  const [marked, setMarked] = useState<Set<number>>(() => {
    if (!resume) return new Set();
    return new Set(resume.marked.map((id) => questions.findIndex((x) => x.id === id)).filter((i) => i >= 0));
  });
  const [states, setStates] = useState<Record<string, QState>>(() => {
    if (!resume) return {};
    const out: Record<string, QState> = {};
    const checked = new Set(resume.checked);
    for (const x of questions) {
      const picks = resume.picks[x.id] ?? [];
      if (picks.length || checked.has(x.id)) out[x.id] = { picks: new Set(picks), checked: checked.has(x.id) };
    }
    return out;
  });
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [showReview, setShowReview] = useState(false);
  // Options the student has struck out, per question (only a visual aid; never graded).
  const [crossed, setCrossed] = useState<Record<string, Set<string>>>(() =>
    resume ? Object.fromEntries(Object.entries(resume.crossed).map(([k, v]) => [k, new Set(v)])) : {}
  );
  // Questions the student chose to skip for now.
  const [skipped, setSkipped] = useState<Set<string>>(() => new Set(resume?.skipped ?? []));

  // ---- Stopwatch: how long the student has been solving -----------------
  // Counted from a fixed start time, so it stays right if the tab sleeps.
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [finalElapsed, setFinalElapsed] = useState<number | null>(null);
  // Basic mode starts straight away; exam mode starts when the student presses Start.
  useEffect(() => {
    if (resume && (mode === "basic" || resume.started)) setStartedAt(Date.now() - resume.elapsed * 1000);
    else if (mode === "basic") setStartedAt(Date.now());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);
  useEffect(() => {
    if (startedAt === null || result?.ok) return;
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    tick();
    const id = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [startedAt, result?.ok]);

  // ---- "62% got this right" (loaded quietly; nothing breaks if it fails) ----
  const [stats, setStats] = useState<QuestionSuccessMap>({});
  useEffect(() => {
    const ids = session.questions.map((x) => x.id);
    if (ids.length === 0) return;
    let cancelled = false;
    fetch("/api/qcm/question-stats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { stats?: QuestionSuccessMap } | null) => {
        if (!cancelled && j?.stats) setStats(j.stats);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [session.questions]);

  // ---- Exam countdown -------------------------------------------------
  // The student sets the time before the exam starts (suggested: about 53 seconds per
  // question). undefined = still on the setup screen, null = started without a timer.
  // Based on a fixed end time, so it stays correct if the tab is in the background.
  const suggestedMin = Math.max(1, estimateMinutes(total));
  const [chosenMin, setChosenMin] = useState<number | null | undefined>(() =>
    resume && mode === "exam" && resume.started ? resume.chosenMin : undefined
  );
  const [minInput, setMinInput] = useState(String(suggestedMin));
  const limitSec = chosenMin ? chosenMin * 60 : 0;
  const [deadline, setDeadline] = useState<number | null>(() =>
    resume && mode === "exam" && resume.started && resume.remaining !== null ? Date.now() + resume.remaining * 1000 : null
  );
  const [remaining, setRemaining] = useState<number | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const autoSubmitted = useRef(false);
  // Colour / announcement thresholds: last 20% (max 5 min) = amber, last 10% (max 1 min) = red.
  const warnAt = Math.min(300, Math.round(limitSec * 0.2));
  const dangerAt = Math.min(60, Math.round(limitSec * 0.1));

  function startExam(min: number | null) {
    setChosenMin(min);
    setStartedAt(Date.now());
    setRemaining(null);
    setDeadline(min ? Date.now() + min * 60_000 : null);
  }

  useEffect(() => {
    if (deadline === null || result?.ok) return;
    const tick = () => setRemaining(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deadline, result?.ok]);

  // Time is up: send the answers given so far, once.
  useEffect(() => {
    if (mode !== "exam" || remaining !== 0 || autoSubmitted.current || result) return;
    autoSubmitted.current = true;
    setTimedOut(true);
    void finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining, mode, result]);

  // ---- Resume later: save progress (debounced) and when the page is closed ----
  const latest = useRef<() => string | null>(() => null);
  latest.current = () => {
    if (!draft || result) return null;
    const picks: Record<string, string[]> = {};
    const checked: string[] = [];
    for (const [id, st] of Object.entries(states)) {
      if (st.picks.size) picks[id] = Array.from(st.picks);
      if (st.checked) checked.push(id);
    }
    const started = mode === "basic" || chosenMin !== undefined;
    if (Object.keys(picks).length === 0) return null;
    const state: DraftState = {
      currentId: questions[current]?.id ?? null,
      picks,
      checked,
      marked: Array.from(marked).map((i) => questions[i]?.id).filter(Boolean) as string[],
      skipped: Array.from(skipped),
      crossed: Object.fromEntries(Object.entries(crossed).map(([k, v]) => [k, Array.from(v)]).filter(([, v]) => v.length)),
      elapsed: startedAt === null ? 0 : Math.max(0, Math.floor((Date.now() - startedAt) / 1000)),
      remaining: deadline === null ? null : Math.max(0, Math.ceil((deadline - Date.now()) / 1000)),
      started,
      chosenMin: chosenMin === undefined ? null : chosenMin,
    };
    return JSON.stringify({ title: draft.title, query: draft.query, mode, questionIds: questions.map((x) => x.id), state });
  };
  useEffect(() => {
    if (!draft || result) return;
    const t = window.setTimeout(() => {
      const body = latest.current();
      if (body) fetch("/api/qcm/draft", { method: "POST", headers: { "Content-Type": "application/json" }, body }).catch(() => {});
    }, 1200);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [states, current, marked, skipped, crossed, chosenMin]);
  useEffect(() => {
    if (!draft) return;
    const flush = () => {
      const body = latest.current();
      if (body) fetch("/api/qcm/draft", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Submitted: the saved copy is no longer needed.
  useEffect(() => {
    if (draft && result?.ok) fetch("/api/qcm/draft", { method: "DELETE" }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result?.ok]);

  const q = questions[current];
  // Language: the student picks FR / EN (remembered on this device). A language
  // chosen in the URL (?lang=en|fr) wins for this session.
  const [en, setEnState] = useState(lang === "en");
  useEffect(() => {
    if (lang !== "auto") return;
    try {
      if (window.localStorage.getItem(LANG_KEY) === "en") setEnState(true);
    } catch {
      /* storage unavailable: stay on French */
    }
  }, [lang]);
  function setEn(v: boolean) {
    setEnState(v);
    try {
      window.localStorage.setItem(LANG_KEY, v ? "en" : "fr");
    } catch {
      /* ignore */
    }
  }
  const hasEnglish = useMemo(
    () => questions.some((x) => x.promptEn || x.explanationEn || x.options.some((o) => o.textEn)),
    [questions]
  );
  // ---- Bookmarks: which questions of this session the student saved ----
  const [bookmarked, setBookmarked] = useState<Set<string>>(new Set());
  useEffect(() => {
    let cancelled = false;
    bookmarkedAmong(questions.map((x) => x.id))
      .then((ids) => {
        if (!cancelled) setBookmarked(new Set(ids));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const setMarkedBookmark = (id: string, on: boolean) =>
    setBookmarked((prev) => {
      const n = new Set(prev);
      on ? n.add(id) : n.delete(id);
      return n;
    });

  // ---- Keyboard (computer) and swipe (phone) shortcuts ----
  // The handlers are refreshed on every render of the question screen; on other
  // screens (timer setup, results) they are empty, so keys and swipes do nothing.
  const keyRef = useRef<((e: KeyboardEvent) => void) | null>(null);
  const swipeRef = useRef<((dir: "left" | "right") => void) | null>(null);
  keyRef.current = null;
  swipeRef.current = null;
  const [showKeys, setShowKeys] = useState(false);
  const [swipeHint, setSwipeHint] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      keyRef.current?.(e);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    // first 3 sessions on a touch screen: show the swipe hint
    try {
      if (!window.matchMedia("(pointer: coarse)").matches) return;
      const n = Number(window.localStorage.getItem("bimaristan:swipe-hint") ?? "0");
      if (n < 3) {
        setSwipeHint(true);
        window.localStorage.setItem("bimaristan:swipe-hint", String(n + 1));
      }
    } catch {
      /* storage blocked: no hint */
    }
  }, []);
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) {
      touch.current = null;
      return;
    }
    const el = e.target as HTMLElement;
    // no swipe from inside a text field, the note, or a horizontally scrollable box
    if (el.closest("input, textarea, select, [contenteditable=true], [data-noswipe]")) {
      touch.current = null;
      return;
    }
    touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Date.now() - start.t > 700 || Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
    if (window.getSelection()?.toString()) return;
    swipeRef.current?.(dx < 0 ? "left" : "right");
  };

  /** English text when EN is on and an English version exists; otherwise French. */
  const pick = (fr: string | null | undefined, enText: string | null | undefined) =>
    en && enText ? enText : (fr ?? "");
  const displayPrompt = pick(q?.prompt, q?.promptEn);
  const displayExplanation = pick(q?.explanation, q?.explanationEn);
  const missingEnglish = en && !!q && !q.promptEn;
  const qState: QState = states[q?.id] ?? { picks: new Set(), checked: false };
  // Basic mode: answered once checked. Exam mode: answered as soon as an option is picked.
  const isAnswered = (id: string) => {
    const st = states[id];
    return !!st && (mode === "exam" ? st.picks.size > 0 : st.checked);
  };
  const answeredCount = useMemo(
    () => questions.filter((x) => isAnswered(x.id)).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [states, questions, mode]
  );
  const pct = total ? Math.round(((current + 1) / total) * 100) : 0;

  function toggleCross(optionId: string) {
    if (mode === "basic" && qState.checked) return;
    const nowCrossed = !(crossed[q.id]?.has(optionId) ?? false);
    setCrossed((prev) => {
      const set = new Set(prev[q.id] ?? []);
      nowCrossed ? set.add(optionId) : set.delete(optionId);
      return { ...prev, [q.id]: set };
    });
    // A struck-out option cannot stay selected.
    if (nowCrossed && qState.picks.has(optionId)) {
      setStates((prev) => {
        const cur = prev[q.id] ?? { picks: new Set<string>(), checked: false };
        const picks = new Set(cur.picks);
        picks.delete(optionId);
        return { ...prev, [q.id]: { ...cur, picks } };
      });
    }
  }
  function toggle(optionId: string) {
    if (mode === "basic" && qState.checked) return;
    if (crossed[q.id]?.has(optionId)) {
      setCrossed((prev) => {
        const set = new Set(prev[q.id] ?? []);
        set.delete(optionId);
        return { ...prev, [q.id]: set };
      });
    }
    setStates((prev) => {
      const cur = prev[q.id] ?? { picks: new Set<string>(), checked: false };
      const picks = new Set(cur.picks);
      picks.has(optionId) ? picks.delete(optionId) : picks.add(optionId);
      return { ...prev, [q.id]: { ...cur, picks } };
    });
  }
  function check() {
    if (qState.picks.size === 0 || qState.checked) return;
    setStates((prev) => ({ ...prev, [q.id]: { ...(prev[q.id] ?? { picks: new Set() }), checked: true } }));
  }
  // Exam mode: record the answer (no reveal) and move on.
  function markCurrentAnswered() {
    setStates((prev) => ({
      ...prev,
      [q.id]: { ...(prev[q.id] ?? { picks: new Set<string>() }), checked: true },
    }));
  }
  /** Leave this question for later: jump to the next one not answered yet (wraps around). */
  function skip() {
    if (isAnswered(q.id)) return;
    const open = (i: number) => i !== current && !isAnswered(questions[i].id);
    let target = -1;
    for (let i = current + 1; i < total && target < 0; i++) if (open(i)) target = i;
    for (let i = 0; i < current && target < 0; i++) if (open(i)) target = i;
    if (target < 0) return;
    setSkipped((prev) => new Set(prev).add(q.id));
    setCurrent(target);
  }
  function examNext() {
    markCurrentAnswered();
    if (qState.picks.size === 0) setSkipped((prev) => new Set(prev).add(q.id));
    setCurrent((c) => Math.min(total - 1, c + 1));
  }
  async function finish() {
    setFinalElapsed(startedAt === null ? null : Math.max(0, Math.round((Date.now() - startedAt) / 1000)));
    setSubmitting(true);
    const selections: Record<string, string[]> = {};
    for (const question of questions) selections[question.id] = Array.from(states[question.id]?.picks ?? []);
    setResult(await submitAttempt({ moduleId: session.moduleId, selections }));
    setSubmitting(false);
  }

  if (result?.ok) {
    // Grade every question the same way the server did (fully / partial / wrong / unanswered).
    const gradeOf = (qq: (typeof questions)[number]): QuestionGrade =>
      gradeQuestion(
        new Set(qq.options.filter((o) => o.isCorrect).map((o) => o.id)),
        states[qq.id]?.picks ?? new Set<string>()
      );
    // Everything that was not fully correct is worth reviewing.
    const wrongQuestions = questions.filter((qq) => gradeOf(qq).kind !== "full");

    if (showReview) {
      return (
        <div className="mx-auto max-w-2xl font-geist">
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-xl font-semibold text-foreground">
              <T>To review (</T>{wrongQuestions.length})
            </h2>
            <button onClick={() => setShowReview(false)} className="rounded-lg border border-qcm-line px-4 py-2 text-sm font-medium text-foreground hover:bg-black/[0.03] dark:border-white/15">
              <T>← Back to results</T>
            </button>
            {hasEnglish && <LangToggle en={en} onChange={setEn} />}
          </div>

          {wrongQuestions.length === 0 ? (
            <div className="rounded-xl border border-qcm-teal/30 bg-qcm-teal/5 p-8 text-center">
              <p className="text-lg font-semibold text-qcm-teal"><T>Perfect score — everything fully correct!</T></p>
            </div>
          ) : (
            <div className="flex flex-col gap-6">
              {wrongQuestions.map((q, idx) => {
                const correctIds = new Set(q.options.filter((o) => o.isCorrect).map((o) => o.id));
                const picks = states[q.id]?.picks ?? new Set<string>();
                const grade = gradeOf(q);
                const LETTERS = ["A", "B", "C", "D", "E"];
                return (
                  <div key={q.id} className="rounded-xl border border-qcm-danger/30 bg-card p-5 dark:border-white/10">
                    {/* Header */}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-qcm-muted dark:text-muted-foreground">Q{idx + 1}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 font-semibold ${
                          grade.kind === "partial"
                            ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                            : grade.kind === "wrong"
                            ? "bg-qcm-danger/10 text-qcm-danger"
                            : "bg-qcm-line/60 text-qcm-muted dark:bg-white/10 dark:text-muted-foreground"
                        }`}
                      >
                        {grade.kind === "partial"
                          ? `Partially correct · ${grade.rightPicked} of ${grade.rightTotal}`
                          : grade.kind === "wrong"
                          ? <T>{"Wrong"}</T>
                          : <T>{"Not answered"}</T>}
                      </span>
                      {q.examYear && <span className="rounded-full bg-qcm-blue/10 px-2 py-0.5 font-semibold text-qcm-blue"><T>{q.examYear}</T></span>}
                      {q.sessionType && <span className={`rounded-full px-2 py-0.5 font-semibold capitalize ${q.sessionType === "rattrapage" ? "bg-amber-500/10 text-amber-600" : "bg-green-500/10 text-green-700"}`}>{q.sessionType === "rattrapage" ? <T>{"Rattrapage"}</T> : <T>{"Ordinaire"}</T>}</span>}
                    </div>

                    <SuccessChip stat={stats[q.id]} className="mt-3" />
                    {/* Question image */}
                    {/* Question text */}
                    <p className="mt-3 text-base font-medium text-foreground">{pick(q.prompt, q.promptEn)}</p>

                    {q.imageUrl && (
                      <div className="mt-3 overflow-hidden rounded-lg border border-qcm-line bg-[#f0edef] dark:bg-white/10 dark:border-white/15">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={q.imageUrl} alt="" className="w-full object-contain" style={{ maxHeight: "320px" }} />
                      </div>
                    )}

                    {/* Options */}
                    <div className="mt-4 flex flex-col gap-2">
                      {q.options.map((opt, i) => {
                        const isCorrect = correctIds.has(opt.id);
                        const wasPicked = picks.has(opt.id);
                        const isWrongPick = wasPicked && !isCorrect;
                        // yellow only when the answer was partly right (no wrong option ticked)
                        const isMissed = isCorrect && !wasPicked && picks.size > 0 && [...picks].every((id) => correctIds.has(id));
                        return (
                          <div key={opt.id} data-state={isMissed ? "missed" : undefined} className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm ${
                            isMissed
                              ? "border-amber-400/70 bg-amber-400/15 font-semibold text-amber-700 dark:text-amber-300"
                              : isCorrect
                              ? "border-qcm-teal/40 bg-qcm-teal/5 font-semibold text-qcm-teal"
                              : isWrongPick
                              ? "border-qcm-danger/40 bg-qcm-danger/5 text-qcm-danger line-through"
                              : "border-qcm-line text-qcm-muted dark:border-white/10 dark:text-muted-foreground"
                          }`}>
                            <span className="mt-px shrink-0 font-bold">{LETTERS[i]}.</span>
                            <span>{pick(opt.text, opt.textEn)}</span>
                            {isCorrect && <span className="ml-auto shrink-0 text-xs">{wasPicked ? <T>{"✓ Correct"}</T> : <T>{"✓ Correct (missed)"}</T>}</span>}
                            {isWrongPick && <span className="ml-auto shrink-0 text-xs"><T>✗ Wrong</T></span>}
                          </div>
                        );
                      })}
                    </div>

                    {/* Explanation */}
                    {pick(q.explanation, q.explanationEn) && (
                      <div className="mt-4 rounded-lg border border-qcm-blue/20 bg-qcm-blue/5 p-4">
                        <p className="mb-1 text-xs font-bold uppercase tracking-wide text-qcm-blue"><T>Explanation</T></p>
                        <div
                          className="prose prose-sm max-w-none text-foreground [&_img]:max-w-full [&_img]:rounded-lg"
                          dangerouslySetInnerHTML={{ __html: pick(q.explanation, q.explanationEn) }}
                        />
                      </div>
                    )}
                    <AddQuestionCard key={q.id} questionId={q.id} en={en} className="mt-3" />
                    <BookmarkButton questionId={q.id} on={bookmarked.has(q.id)} onChange={(on) => setMarkedBookmark(q.id, on)} className="mt-3" />
                    <FlagQuestion questionId={q.id} className="mt-3" />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-qcm-line bg-white p-8 text-center font-geist dark:bg-card dark:border-white/15">
        {mode === "exam" ? (
          <div
            data-testid="score-twenty"
            className="mx-auto flex size-24 flex-col items-center justify-center rounded-full bg-qcm-tintbg text-qcm-blue dark:bg-tint"
          >
            <span className="text-3xl font-bold leading-none"><T>{toTwenty(result.score)}</T></span>
            <span className="mt-1 text-xs font-semibold">/ 20</span>
          </div>
        ) : (
          <div className="mx-auto flex size-24 items-center justify-center rounded-full bg-qcm-tintbg text-3xl font-bold text-qcm-blue dark:bg-tint">{result.score}%</div>
        )}
        <h2 className="mt-6 text-2xl font-semibold text-qcm-ink dark:text-foreground"><T>Session complete</T></h2>
        {finalElapsed !== null && (
          <p data-testid="time-taken" className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-qcm-muted dark:text-muted-foreground">
            <Timer className="size-4" aria-hidden /> <T>Time taken: </T><strong className="tabular-nums text-qcm-ink dark:text-foreground"><T>{formatClock(finalElapsed)}</T></strong>
          </p>
        )}
        {timedOut && (
          <p role="status" data-testid="timeup-note" className="mt-3 rounded-lg bg-amber-500/10 px-4 py-2 text-sm font-medium text-amber-700 dark:text-amber-300">
            <T>Time&apos;s up. Your answers so far were submitted automatically.</T>
          </p>
        )}
        <p className="mt-2 text-qcm-muted dark:text-muted-foreground">
          <T>Fully correct questions score 100%. A partly correct question scores the share of right options you found.
          One wrong option makes the whole question 0.</T>
        </p>

        <div className="mt-6 grid grid-cols-2 gap-3 text-left sm:grid-cols-4">
          {[
            { label: "Fully correct", value: result.correctCount, tone: "text-qcm-teal" },
            { label: "Partially correct", value: result.partialCount, tone: "text-amber-700 dark:text-amber-300" },
            { label: "Wrong", value: result.wrongCount, tone: "text-qcm-danger" },
            { label: "Not answered", value: result.unansweredCount, tone: "text-qcm-muted dark:text-muted-foreground" },
          ].map((t) => (
            <div key={t.label} className="rounded-xl border border-qcm-line px-3 py-3 dark:border-white/15">
              <p className={`text-2xl font-semibold tabular-nums ${t.tone}`}>
                {t.value}
                <span className="text-sm font-medium text-qcm-muted dark:text-muted-foreground"> / {result.total}</span>
              </p>
              <p className="mt-0.5 text-xs font-medium text-qcm-muted dark:text-muted-foreground"><T>{t.label}</T></p>
            </div>
          ))}
        </div>

        {wrongQuestions.length > 0 && (
          <div className="mt-6 rounded-xl border border-qcm-danger/30 bg-qcm-danger/5 px-5 py-4">
            <p className="text-sm font-semibold text-qcm-danger">{wrongQuestions.length} <T>question</T><T>{wrongQuestions.length === 1 ? "" : "s"}</T> <T>not fully correct</T></p>
            <button
              onClick={() => setShowReview(true)}
              className="mt-3 w-full rounded-lg bg-qcm-danger px-6 py-2.5 text-sm font-semibold text-white hover:bg-qcm-danger/90"
            >
              <T>Review these questions + explanations</T>
            </button>
          </div>
        )}

        {wrongQuestions.length === 0 && (
          <div className="mt-6 rounded-xl border border-qcm-teal/30 bg-qcm-teal/5 px-5 py-3">
            <p className="text-sm font-semibold text-qcm-teal"><T>Perfect score! Everything fully correct 🎉</T></p>
          </div>
        )}

        <div className="mt-8 flex justify-center gap-3">
          <button onClick={() => router.push("/dashboard")} className="rounded-lg bg-qcm-blue px-6 py-3 text-sm font-medium text-white"><T>Back to dashboard</T></button>
          <button onClick={() => { setResult(null); setStates({}); setCurrent(0); setShowReview(false); setTimedOut(false); autoSubmitted.current = false; setRemaining(null); setDeadline(null); setChosenMin(undefined); setCrossed({}); setSkipped(new Set()); setElapsed(0); setFinalElapsed(null); setStartedAt(mode === "basic" ? Date.now() : null); }} className="rounded-lg border border-qcm-line px-6 py-3 text-sm font-medium text-qcm-ink dark:border-white/15 dark:text-foreground"><T>Retake</T></button>
        </div>
      </div>
    );
  }
  if (result && !result.ok) {
    return <div className="mx-auto max-w-xl rounded-xl border border-qcm-danger/30 bg-qcm-danger/10 p-6 text-center font-geist"><p className="font-medium text-qcm-danger"><T>{result.error}</T></p><button onClick={() => setResult(null)} className="mt-4 rounded-lg border border-qcm-line px-5 py-2 text-sm dark:border-white/15"><T>Try again</T></button></div>;
  }
  if (!q) return <p className="font-geist text-qcm-muted dark:text-muted-foreground"><T>This module has no questions yet.</T></p>;

  if (mode === "exam" && chosenMin === undefined) {
    const n = Number(minInput);
    const valid = /^\d{1,3}$/.test(minInput.trim()) && n >= 1 && n <= 600;
    const presets = Array.from(new Set([suggestedMin, 15, 30, 60, 90, 120])).sort((a, b) => a - b);
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-qcm-line bg-white p-6 font-geist dark:border-white/15 dark:bg-card sm:p-8" data-testid="timer-setup">
        <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-qcm-tintbg text-qcm-blue dark:bg-tint">
          <Timer className="size-6" aria-hidden />
        </div>
        <h2 className="mt-4 text-center text-2xl font-semibold text-qcm-ink dark:text-foreground"><T>Set your exam time</T></h2>
        <p className="mt-2 text-center text-sm text-qcm-muted dark:text-muted-foreground">
          {total} <T>question</T><T>{total === 1 ? "" : "s"}</T><T>. When the time runs out, your answers are submitted automatically.</T>
        </p>
        <form
          className="mt-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) startExam(n);
          }}
        >
          <label htmlFor="exam-minutes" className="text-sm font-medium text-qcm-ink dark:text-foreground"><T>Time in minutes</T></label>
          <input
            id="exam-minutes"
            inputMode="numeric"
            autoComplete="off"
            value={minInput}
            onChange={(e) => setMinInput(e.target.value.replace(/[^\d]/g, "").slice(0, 3))}
            aria-invalid={!valid}
            className="mt-2 h-12 w-full rounded-lg border border-qcm-line bg-white px-4 text-lg font-semibold tabular-nums text-qcm-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-qcm-blue dark:border-white/20 dark:bg-background dark:text-foreground"
          />
          <p className={cn("mt-1.5 text-xs", valid ? "text-qcm-muted dark:text-muted-foreground" : "text-qcm-danger")} data-testid="timer-hint">
            {valid ? (n >= 60 ? `${Math.floor(n / 60)}h ${n % 60 ? `${n % 60}m` : ""}`.trim() : `${n} minute${n === 1 ? "" : "s"}`) : <T>{"Enter a whole number from 1 to 600."}</T>}
          </p>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={tUi("Quick choices")}>
            {presets.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMinInput(String(m))}
                aria-pressed={minInput === String(m)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                  minInput === String(m)
                    ? "border-black bg-black text-white dark:border-foreground dark:bg-foreground dark:text-background"
                    : "border-qcm-line text-qcm-ink hover:bg-qcm-tintbg dark:border-white/20 dark:text-foreground dark:hover:bg-white/5"
                )}
              >
                {m} <T>min</T>{m === suggestedMin ? <T>{" · suggested"}</T> : ""}
              </button>
            ))}
          </div>
          <button
            type="submit"
            disabled={!valid}
            className="mt-6 w-full rounded-lg bg-black px-8 py-3 text-base font-bold text-white shadow-[0px_10px_15px_-3px_rgba(0,0,0,0.2)] disabled:opacity-50 dark:bg-foreground dark:text-background"
          >
            <T>Start exam</T>
          </button>
          <button
            type="button"
            onClick={() => startExam(null)}
            className="mt-3 w-full rounded-lg px-4 py-2 text-sm font-medium text-qcm-muted underline-offset-2 hover:underline dark:text-muted-foreground"
          >
            <T>Start without a timer</T>
          </button>
        </form>
      </div>
    );
  }

  const isLast = current === total - 1;
  const allChecked = answeredCount === total;
  const canSkip = !isAnswered(q.id) && questions.some((x, i) => i !== current && !isAnswered(x.id));

  const goNext = () => {
    if (isLast) return;
    if (mode === "exam") examNext();
    else setCurrent((c) => Math.min(total - 1, c + 1));
  };
  const goPrev = () => setCurrent((c) => Math.max(0, c - 1));
  keyRef.current = (e: KeyboardEvent) => {
    const k = e.key;
    const revealed = mode === "basic" && qState.checked;
    const letter = LETTERS.indexOf(k.toUpperCase());
    const digit = /^[1-8]$/.test(k) ? Number(k) - 1 : -1;
    const idx = letter >= 0 && k.length === 1 ? letter : digit;
    if (idx >= 0 && idx < q.options.length) {
      if (!revealed) toggle(q.options[idx].id);
      e.preventDefault();
    } else if (k === "Enter") {
      e.preventDefault();
      if (mode === "basic") {
        if (!qState.checked) check();
        else goNext();
      } else goNext();
    } else if (k === "ArrowRight" || k === "n" || k === "N") {
      e.preventDefault();
      goNext();
    } else if (k === "ArrowLeft" || k === "p" || k === "P") {
      e.preventDefault();
      goPrev();
    } else if (k === "k" || k === "K") {
      e.preventDefault();
      const on = !bookmarked.has(q.id);
      setMarkedBookmark(q.id, on);
      setBookmark(q.id, on)
        .then((r) => {
          if (!r.ok) setMarkedBookmark(q.id, !on);
        })
        .catch(() => setMarkedBookmark(q.id, !on));
    } else if (k === "m" || k === "M") {
      e.preventDefault();
      setMarked((p) => {
        const n = new Set(p);
        n.has(current) ? n.delete(current) : n.add(current);
        return n;
      });
    } else if ((k === "s" || k === "S") && canSkip) {
      e.preventDefault();
      skip();
    } else if (k === "?" || k === "h" || k === "H") {
      e.preventDefault();
      setShowKeys((v) => !v);
    } else if (k === "Escape") {
      setShowKeys(false);
    }
  };
  swipeRef.current = (dir) => {
    setSwipeHint(false);
    if (dir === "left") goNext();
    else goPrev();
  };
  // Smaller number boxes for long sessions so the whole panel always fits on screen.
  const dense = total > 60 ? 2 : total > 30 ? 1 : 0;

  return (
    <div className="flex gap-6 font-geist">
      {mode === "exam" && (
        <p className="sr-only" aria-live="polite">
          {remaining === warnAt ? `${formatClock(warnAt)} left.` : remaining === dangerAt ? `${formatClock(dangerAt)} left.` : remaining === 0 ? <T>{"Time is up."}</T> : ""}
        </p>
      )}
      {/* LEFT: Navigator + Stats (w-288) */}
      <aside className="hidden w-[288px] shrink-0 flex-col gap-6 lg:sticky lg:top-[75px] lg:flex lg:max-h-[calc(100dvh-95px)] lg:self-start lg:overflow-y-auto" data-testid="question-navigator">
        {/* Navigation grid */}
        <div className="rounded-xl border border-qcm-line bg-white p-[17px] dark:bg-card dark:border-white/15">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium uppercase tracking-[0.7px] text-[#545f73] dark:text-muted-foreground"><T>Navigation</T></h3>
            <span className="rounded bg-[#d5e0f8] px-1 text-xs font-bold text-[#1b1b1d] dark:text-foreground dark:bg-tint">{current + 1} / {total}</span>
          </div>
          <div className={cn("mt-4 grid", dense === 0 ? "grid-cols-5 gap-2" : dense === 1 ? "grid-cols-7 gap-1" : "grid-cols-9 gap-1")}>
            {questions.map((qq, i) => {
              const st = states[qq.id];
              const isCur = i === current;
              const answered = isAnswered(qq.id);
              // Basic mode shows how each checked question went; exam mode never reveals it.
              const kind =
                mode === "basic" && st?.checked
                  ? gradeQuestion(new Set(qq.options.filter((o) => o.isCorrect).map((o) => o.id)), st.picks).kind
                  : null;
              const label =
                `Question ${i + 1}` +
                (kind === "full" ? ", fully correct" : kind === "partial" ? ", partially correct" : kind === "wrong" ? ", wrong" : answered ? ", answered" : skipped.has(qq.id) ? ", skipped" : "");
              return (
                <button key={qq.id} onClick={() => setCurrent(i)} aria-label={label} aria-current={isCur ? "true" : undefined}
                  data-testid={`nav-${i}`} data-state={kind ?? (answered ? "answered" : skipped.has(qq.id) ? "skipped" : "open")}
                  className={cn("flex items-center justify-center transition-colors",
                    dense === 0 ? "size-10 rounded-lg text-sm" : dense === 1 ? "size-8 rounded-md text-xs" : "size-6 rounded text-[10px]",
                    kind === "full" ? "bg-qcm-teal font-bold text-white"
                    : kind === "partial" ? "bg-amber-400 font-bold text-black"
                    : kind === "wrong" ? "bg-qcm-danger font-bold text-white"
                    : isCur ? "bg-black font-bold text-white shadow-[0px_10px_15px_-3px_rgba(0,0,0,0.1)] dark:bg-foreground dark:border-foreground dark:text-background"
                    : answered ? "bg-[#d5e0f8] font-medium text-[#586377] dark:text-muted-foreground dark:bg-tint"
                    : skipped.has(qq.id) ? "border border-dashed border-amber-500 font-medium text-[#1b1b1d] hover:bg-qcm-tintbg dark:text-foreground dark:hover:bg-white/5"
                    : "border border-qcm-line font-medium text-[#1b1b1d] hover:bg-qcm-tintbg dark:text-foreground dark:hover:bg-white/5 dark:border-white/15",
                    isCur && "ring-2 ring-black ring-offset-2 ring-offset-white dark:ring-foreground dark:ring-offset-card")}>
                  {i + 1}
                </button>
              );
            })}
          </div>
          {mode === "basic" && (
            <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#545f73] dark:text-muted-foreground" aria-label={tUi("Colour key")}>
              <li className="inline-flex items-center gap-1"><span className="size-2.5 rounded-sm bg-qcm-teal" aria-hidden /> <T>Correct</T></li>
              <li className="inline-flex items-center gap-1"><span className="size-2.5 rounded-sm bg-amber-400" aria-hidden /> <T>Partial</T></li>
              <li className="inline-flex items-center gap-1"><span className="size-2.5 rounded-sm bg-qcm-danger" aria-hidden /> <T>Wrong</T></li>
            </ul>
          )}
          <button className="mt-4 w-full rounded-lg border border-[#76777d] py-[9px] text-base text-black hover:bg-qcm-tintbg dark:text-foreground dark:hover:bg-white/5 dark:border-white/30"><T>View All Questions</T></button>
        </div>
        {/* Live session stats */}
        <div className="rounded-xl border border-qcm-line bg-white px-[17px] pb-[17px] pt-4 dark:bg-card dark:border-white/15">
          <h3 className="text-sm font-medium uppercase tracking-[0.7px] text-[#545f73] dark:text-muted-foreground"><T>Live Session Stats</T></h3>
          <div className="mt-4 flex items-end justify-between">
            <div>
              <p className="text-xs font-semibold tracking-[0.36px] text-[#545f73] dark:text-muted-foreground"><T>Answered</T></p>
              <p className="text-black dark:text-foreground"><span className="text-base">{answeredCount}</span> <span className="text-sm font-medium">/ {total}</span></p>
            </div>
            <div className="text-right">
              <p className="text-xs font-semibold tracking-[0.36px] text-[#545f73] dark:text-muted-foreground"><T>Progress</T></p>
              <p className="text-base text-black dark:text-foreground">{pct}%</p>
            </div>
          </div>
          <div className="mt-[9px] border-t border-qcm-line pt-[9px] dark:border-white/15">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold tracking-[0.36px] text-[#545f73] dark:text-muted-foreground"><T>{session.moduleTitle}</T></p>
              <p className="text-xs font-bold text-[#1b1b1d] dark:text-foreground">{pct}%</p>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#f0edef] dark:bg-white/10"><div className="h-full rounded-full bg-black dark:bg-foreground" style={{ width: `${pct}%` }} /></div>
          </div>
        </div>
      </aside>

      {/* CENTER: progress + question card */}
      <div className="flex min-w-px flex-1 flex-col gap-6">
        {/* Progress bar */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-1">
            <span className="min-w-0 text-xs font-semibold tracking-[0.36px] text-[#545f73] dark:text-muted-foreground"><T>In progress: </T><T>{session.moduleTitle}</T> {current + 1}/{total}</span>
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              {mode === "exam" && chosenMin && remaining !== null && (
                <span
                  role="timer"
                  aria-label={tUi("Time remaining")}
                  data-testid="exam-timer"
                  title={`Time limit: ${formatClock(limitSec)}`}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold tabular-nums",
                    remaining <= dangerAt
                      ? "border-qcm-danger/40 bg-qcm-danger/10 text-qcm-danger"
                      : remaining <= warnAt
                      ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                      : "border-qcm-line text-black dark:border-white/20 dark:text-foreground"
                  )}
                >
                  <Timer className="size-3.5" aria-hidden />
                  <T>{formatClock(remaining)}</T>
                </span>
              )}
              {(mode === "basic" || !chosenMin) && startedAt !== null && (
                <span
                  role="timer"
                  aria-label={tUi("Time spent")}
                  data-testid="elapsed-timer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-qcm-line px-3 py-1 text-xs font-bold tabular-nums text-black dark:border-white/20 dark:text-foreground"
                >
                  <Timer className="size-3.5" aria-hidden />
                  <T>{formatClock(elapsed)}</T>
                </span>
              )}
              {hasEnglish && <LangToggle en={en} onChange={setEn} />}
              <span className="whitespace-nowrap text-xs font-bold text-black dark:text-foreground">{pct}<T>% Complete</T></span>
            </div>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#eae7e9] dark:bg-white/10"><div className="h-full bg-black dark:bg-foreground" style={{ width: `${pct}%` }} /></div>
        </div>

        {/* Question card */}
        <div className="flex flex-col gap-8 rounded-xl border border-qcm-line bg-white p-[33px] max-sm:gap-5 max-sm:p-3.5 dark:bg-card dark:border-white/15" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} data-testid="question-card">
          {swipeHint && (
            <p className="-mb-4 flex items-center justify-center gap-2 rounded-lg bg-qcm-blue/10 px-3 py-1.5 text-xs font-semibold text-qcm-blue sm:hidden" data-testid="swipe-hint">
              ← <T>Swipe to change question</T> →
            </p>
          )}
          {showKeys && (
            <div className="-mb-4 rounded-xl border border-qcm-line bg-qcm-tintbg p-4 text-sm dark:border-white/15 dark:bg-tint" data-testid="keys-help">
              <div className="mb-2 flex items-center justify-between">
                <p className="font-semibold text-foreground"><T>Keyboard shortcuts</T></p>
                <button type="button" onClick={() => setShowKeys(false)} aria-label={tUi("Close")}><X className="size-4" /></button>
              </div>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
                {[
                  ["A – E / 1 – 5", "Tick or untick an option"],
                  ["Enter", mode === "basic" ? "Check, then next question" : "Next question"],
                  ["→ / N", "Next question"],
                  ["← / P", "Previous question"],
                  ["K", "Bookmark the question"],
                  ["M", "Mark for review"],
                  ["S", "Skip for now"],
                  ["?", "Show or hide this help"],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center gap-2">
                    <dt><kbd className="rounded border border-qcm-line bg-white px-1.5 py-0.5 font-mono text-xs dark:border-white/20 dark:bg-white/10">{k}</kbd></dt>
                    <dd className="text-qcm-muted dark:text-foreground/70"><T>{v}</T></dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          {/* header: tag + Q# then question then image below */}
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {q.difficulty && <span className="rounded-full bg-[#131b2e] px-2 py-1 text-base text-[#7c839b]"><T>{q.difficulty}</T></span>}
              <span className="text-xs font-bold uppercase tracking-[1.2px] text-[#545f73] dark:text-muted-foreground"><T>Question </T>{current + 1}</span>
              <span className="rounded-full bg-qcm-teal/10 px-2 py-1 text-xs font-bold uppercase tracking-wide text-qcm-teal"><T>Select all that apply</T></span>
              {q.examYear && (
                <span className="rounded-full bg-qcm-blue/10 px-2 py-1 text-xs font-semibold text-qcm-blue">
                  <T>{q.examYear}</T>
                </span>
              )}
              {q.sessionType && (
                <span className={`rounded-full px-2 py-1 text-xs font-semibold capitalize ${
                  q.sessionType === "rattrapage"
                    ? "bg-amber-500/10 text-amber-600"
                    : "bg-green-500/10 text-green-700"
                }`}>
                  {q.sessionType === "rattrapage" ? <T>{"Rattrapage"}</T> : <T>{"Ordinaire"}</T>}
                </span>
              )}
              <span className="ml-auto flex items-center gap-2">
                <button type="button" onClick={() => setShowKeys((v) => !v)} className="hidden items-center gap-1 rounded-lg border border-qcm-line px-2 py-1.5 text-xs font-semibold text-qcm-muted hover:text-foreground lg:inline-flex dark:border-white/15" title={tUi("Keyboard shortcuts (?)")} data-testid="keys-btn">
                  <Keyboard className="size-4" aria-hidden />
                </button>
                <BookmarkButton questionId={q.id} on={bookmarked.has(q.id)} onChange={(on) => setMarkedBookmark(q.id, on)} />
              </span>
            </div>
            <h2 className="text-2xl font-medium leading-[33px] tracking-[-0.24px] text-[#1b1b1d] dark:text-foreground"><T>{displayPrompt}</T></h2>
            {missingEnglish && (
              <p className="-mt-4 text-xs text-qcm-muted dark:text-muted-foreground"><T>No English version yet for this question, showing French.</T></p>
            )}
            {q.imageUrl && (
              <div className="w-full overflow-hidden rounded-xl border border-qcm-line bg-[#f0edef] dark:bg-white/10 dark:border-white/15">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={q.imageUrl} alt="" className="w-full object-contain" style={{ maxHeight: "480px" }} />
              </div>
            )}
          </div>

          {/* options — A–E lettered boxes (always multi-select) */}
          <div className="flex flex-col gap-4 max-sm:gap-2">
            {q.options.map((opt, i) => {
              const picked = qState.picks.has(opt.id);
              const revealed = mode === "basic" && qState.checked;
              // a right option the student didn't tick is shown in yellow…
              // only for a partly right answer (some right options ticked, no wrong one)
              const isMissed = revealed && opt.isCorrect && !picked && qState.picks.size > 0 && q.options.every((o) => o.isCorrect || !qState.picks.has(o.id));
              const isCorrect = revealed && opt.isCorrect && !isMissed;
              const isWrongPick = revealed && picked && !opt.isCorrect;
              const struck = !revealed && (crossed[q.id]?.has(opt.id) ?? false);
              return (
                <div key={opt.id} className="relative flex items-stretch gap-2">
                  <button onClick={() => toggle(opt.id)} disabled={revealed} data-testid={`option-${i}`}
                    className={cn("flex min-w-0 flex-1 items-center gap-0 rounded-xl border p-[17px] text-left transition-colors max-sm:p-3 max-sm:pr-11",
                      isCorrect && "border-qcm-teal bg-qcm-teal/10",
                      isMissed && "border-amber-400 bg-amber-400/15 dark:border-amber-400/80",
                      isWrongPick && "border-qcm-danger bg-qcm-danger/10",
                      !revealed && picked && "border-black bg-qcm-tintbg dark:bg-tint dark:border-white/60",
                      !revealed && !picked && "border-qcm-line hover:border-black/40 dark:border-white/15",
                      revealed && !isCorrect && !isMissed && !isWrongPick && "border-qcm-line opacity-60 dark:border-white/15",
                      struck && "opacity-50")}>
                    <span className="pr-4 max-sm:pr-3">
                      <span className={cn("flex size-8 items-center justify-center rounded-lg border text-base max-sm:size-7 max-sm:rounded-full max-sm:text-xs max-sm:font-bold",
                        isCorrect && "border-qcm-teal bg-qcm-teal text-white",
                        isMissed && "border-amber-400 bg-amber-400 text-black",
                        isWrongPick && "border-qcm-danger bg-qcm-danger text-white",
                        !revealed && picked && "border-black bg-black text-white dark:bg-foreground dark:border-foreground dark:text-background",
                        !revealed && !picked && "border-qcm-line text-[#1b1b1d] dark:text-foreground dark:border-white/15")}>
                        {LETTERS[i]}
                      </span>
                    </span>
                    <span className={cn("min-w-0 break-words text-base text-[#1b1b1d] max-sm:text-[15px] max-sm:font-semibold max-sm:leading-snug dark:text-foreground", struck && "line-through")}>{pick(opt.text, opt.textEn)}</span>
                    {isMissed && (
                      <span className="ml-auto shrink-0 pl-3 text-xs font-semibold text-amber-700 dark:text-amber-300" data-testid={`missed-${i}`}>
                        <T>Correct, not picked</T>
                      </span>
                    )}
                  </button>
                  {!revealed && (
                    <button
                      type="button"
                      onClick={() => toggleCross(opt.id)}
                      aria-pressed={struck}
                      aria-label={struck ? `Bring back option ${LETTERS[i]}` : `Cross out option ${LETTERS[i]}`}
                      title={struck ? "Bring back this option" : "Cross out this option"}
                      data-testid={`cross-${i}`}
                      className={cn("flex w-11 shrink-0 items-center justify-center rounded-xl border transition-colors max-sm:absolute max-sm:inset-y-0 max-sm:right-0 max-sm:border-0 max-sm:bg-transparent",
                        struck
                          ? "border-black bg-black text-white max-sm:text-black dark:border-foreground dark:bg-foreground dark:text-background dark:max-sm:bg-transparent dark:max-sm:text-foreground"
                          : "border-qcm-line text-qcm-muted hover:border-black/40 hover:text-black dark:border-white/15 dark:text-muted-foreground dark:hover:text-foreground")}
                    >
                      <Strikethrough className="size-4" aria-hidden />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* got it wrong (or only partly right): keep it as a flashcard */}
          {mode === "basic" && qState.checked && gradeQuestion(new Set(q.options.filter((o) => o.isCorrect).map((o) => o.id)), qState.picks).kind !== "full" && (
            <AddQuestionCard key={q.id} questionId={q.id} en={en} className="-mt-2" />
          )}

          {/* how many students got it right (after the answer is revealed) */}
          {mode === "basic" && qState.checked && <SuccessChip stat={stats[q.id]} className="-mt-4" />}

          {/* explanation after check (basic mode only) */}
          {mode === "basic" && qState.checked && displayExplanation && (
            <div className="rounded-xl border border-qcm-line bg-qcm-tintbg p-5 dark:bg-tint dark:border-white/15">
              <p className="text-sm font-bold uppercase tracking-wide text-qcm-blue"><T>Explanation</T></p>
              <div
                className="mt-2 text-base text-[#1b1b1d] dark:text-foreground [&_b]:font-bold [&_i]:italic [&_u]:underline"
                dangerouslySetInnerHTML={{ __html: displayExplanation ?? "" }}
              />
            </div>
          )}

          {/* personal note — always visible */}
          <QuestionNote
            questionId={q.id}
            sessionModuleId={session.moduleId}
            sessionModuleTitle={session.moduleTitle}
          />
          <FlagQuestion questionId={q.id} className="-mt-2" />

          {/* actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-qcm-line pt-[33px] dark:border-white/15">
            <div className="flex gap-2">
              <button onClick={() => setMarked((p) => { const n = new Set(p); n.has(current) ? n.delete(current) : n.add(current); return n; })}
                className={cn("inline-flex items-center gap-1 rounded-lg border px-3 py-[9px] text-sm sm:px-[25px] sm:text-base",
                  marked.has(current) ? "border-black bg-black text-white dark:bg-foreground dark:border-foreground dark:text-background" : "border-[#76777d] text-black hover:bg-qcm-tintbg dark:text-foreground dark:hover:bg-white/5 dark:border-white/30")}>
                <Flag className="size-4" /> <T>Mark for Review</T>
              </button>
              <button onClick={() => setCurrent((c) => Math.max(0, c - 1))} disabled={current === 0}
                className="rounded-lg border border-[#76777d] px-3 py-[9px] text-sm text-black hover:bg-qcm-tintbg disabled:opacity-40 sm:px-[25px] sm:text-base dark:text-foreground dark:hover:bg-white/5 dark:border-white/30"><T>Previous</T></button>
              {canSkip && (
                <button onClick={skip} data-testid="skip-question"
                  className="rounded-lg border border-[#76777d] px-3 py-[9px] text-sm text-black hover:bg-qcm-tintbg sm:px-[25px] sm:text-base dark:text-foreground dark:hover:bg-white/5 dark:border-white/30"><T>Skip</T></button>
              )}
            </div>
            <div className="flex gap-2">
              {mode === "exam" ? (
                isLast ? (
                  <button onClick={() => { markCurrentAnswered(); finish(); }} disabled={submitting}
                    className="rounded-lg bg-black px-8 py-2 text-base font-bold text-white shadow-[0px_10px_15px_-3px_rgba(0,0,0,0.2)] disabled:opacity-60 dark:bg-foreground dark:border-foreground dark:text-background">{submitting ? <T>{"Submitting…"}</T> : <T>{"Finish & See Score"}</T>}</button>
                ) : (
                  <button onClick={examNext}
                    className="rounded-lg bg-black px-8 py-2 text-base font-bold text-white shadow-[0px_10px_15px_-3px_rgba(0,0,0,0.2)] dark:bg-foreground dark:border-foreground dark:text-background"><T>Next Question</T></button>
                )
              ) : !qState.checked ? (
                <button onClick={check} disabled={qState.picks.size === 0}
                  className="rounded-lg bg-[#eae7e9] px-8 py-2 text-base font-bold text-black hover:bg-[#e0dcde] disabled:opacity-50 dark:text-foreground dark:bg-white/10"><T>Check</T></button>
              ) : isLast ? (
                <button onClick={finish} disabled={submitting || !allChecked}
                  className="rounded-lg bg-black px-8 py-2 text-base font-bold text-white shadow-[0px_10px_15px_-3px_rgba(0,0,0,0.2)] disabled:opacity-60 dark:bg-foreground dark:border-foreground dark:text-background">{submitting ? <T>{"Submitting…"}</T> : <T>{"Finish & See Score"}</T>}</button>
              ) : (
                <button onClick={() => setCurrent((c) => Math.min(total - 1, c + 1))}
                  className="rounded-lg bg-black px-8 py-2 text-base font-bold text-white shadow-[0px_10px_15px_-3px_rgba(0,0,0,0.2)] dark:bg-foreground dark:border-foreground dark:text-background"><T>Next Question</T></button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
