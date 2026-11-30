"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Loader2, RotateCcw, Shuffle, WifiOff, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { T } from "@/components/i18n/lang-provider";
import { listSavedLessons, loadOfflineQuestions, offlineValidUntil, pictureUrl, recheckOfflineQcm, type OQuestion, type SavedLesson } from "@/lib/offline-qcm";

const LETTERS = "ABCDEFGHIJ";
const SIZES = [10, 20, 40, 0];

type Grade = "right" | "partial" | "wrong" | "skipped";

/** Same rule as online: all right options and no wrong one = right; only right ones but not all = partial. */
function grade(q: OQuestion, picks: Set<string>): Grade {
  if (picks.size === 0) return "skipped";
  const right = new Set(q.options.filter((o) => o.isCorrect).map((o) => o.id));
  if ([...picks].some((id) => !right.has(id))) return "wrong";
  return picks.size === right.size ? "right" : "partial";
}

function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

/** Practise the MCQs saved on this phone. Nothing is sent: it's practice only. */
export function OfflinePractice() {
  const [saved, setSaved] = useState<SavedLesson[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [size, setSize] = useState(20);
  const [random, setRandom] = useState(true);
  const [en, setEn] = useState(false);
  const [online, setOnline] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [until, setUntil] = useState<string | null>(null);
  const [session, setSession] = useState<OQuestion[] | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("warm") === "1") return;
    setOnline(navigator.onLine);
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    void (async () => {
      setSaved(await listSavedLessons());
      setUntil(await offlineValidUntil());
      if (navigator.onLine) {
        const r = await recheckOfflineQcm().catch(() => null);
        if (r?.wiped) setMsg("Your subscription has ended, so the offline MCQs were removed.");
        else if (r?.removed) setMsg(`${r.removed} lesson(s) removed: they are no longer in your subscription.`);
        setSaved(await listSavedLessons());
        setUntil(await offlineValidUntil());
      }
    })();
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  const modules = useMemo(() => {
    const m = new Map<string, { title: string; unit: string; lessons: SavedLesson[] }>();
    for (const l of saved ?? []) {
      const k = `${l.unitTitle}|${l.moduleTitle}`;
      const e = m.get(k) ?? { title: l.moduleTitle, unit: l.unitTitle, lessons: [] };
      e.lessons.push(l);
      m.set(k, e);
    }
    return [...m.values()];
  }, [saved]);

  const pickedCount = (saved ?? []).filter((l) => picked.has(l.lessonId)).reduce((n, l) => n + l.count, 0);
  const days = until ? Math.max(0, Math.ceil((new Date(until).getTime() - Date.now()) / 86_400_000)) : 0;

  async function start() {
    setMsg(null);
    setLoading(true);
    const r = await loadOfflineQuestions([...picked]);
    setLoading(false);
    if (!r.ok) {
      setMsg(r.error);
      setSaved(await listSavedLessons());
      return;
    }
    let qs = random ? shuffle(r.questions) : r.questions;
    if (size > 0) qs = qs.slice(0, size);
    if (!qs.length) {
      setMsg("These lessons have no questions.");
      return;
    }
    setSession(qs);
  }

  if (session) return <Runner questions={session} en={en} setEn={setEn} onExit={() => setSession(null)} />;

  return (
    <main className="min-h-screen bg-surface px-4 py-6 dark:bg-background" data-testid="offline-practice">
      <div className="mx-auto max-w-xl">
        <h1 className="text-2xl font-bold text-foreground"><T>Offline MCQs</T></h1>
        <p className="mt-1 text-sm text-qcm-muted dark:text-foreground/70"><T>Practice only: your answers here are not saved and don't count in your stats.</T></p>
        {!online && (
          <p className="mt-3 flex items-center gap-2 rounded-lg bg-amber-100 px-3 py-2 text-sm font-medium text-amber-900" data-testid="offline-note">
            <WifiOff className="size-4" aria-hidden /> <T>You are offline.</T>
          </p>
        )}
        {saved && saved.length > 0 && (
          <p className="mt-2 text-xs text-qcm-muted" data-testid="valid-days">
            {days > 0 ? <><T>Usable offline for</T> {days} <T>day</T>{days === 1 ? "" : "s"}</> : <T>Connect once to check your subscription</T>}
          </p>
        )}
        {msg && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200" data-testid="offline-qcm-msg"><T>{msg}</T></p>}

        {saved === null ? (
          <p className="mt-10 flex items-center justify-center gap-2 text-sm text-qcm-muted"><Loader2 className="size-4 animate-spin" aria-hidden /> <T>Loading…</T></p>
        ) : saved.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-qcm-line p-8 text-center text-sm text-qcm-muted dark:border-white/15">
            <T>No MCQs saved yet. Go online, open QCM → Offline MCQs and download the modules you want.</T>
            {online && <a href="/dashboard/qcm/offline" className="mt-4 block font-semibold text-qcm-blue"><T>Download MCQs</T></a>}
          </div>
        ) : (
          <>
            <section className="mt-5 rounded-2xl border border-qcm-line bg-card p-4 dark:border-white/10">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-foreground"><T>Choose the lessons</T></p>
                <button type="button" className="text-xs font-semibold text-qcm-blue" onClick={() => setPicked(picked.size === saved.length ? new Set() : new Set(saved.map((l) => l.lessonId)))} data-testid="pick-all">
                  {picked.size === saved.length ? <T>Clear selection</T> : <T>Select all</T>}
                </button>
              </div>
              <ul className="mt-3 flex flex-col gap-3">
                {modules.map((m) => {
                  const ids = m.lessons.map((l) => l.lessonId);
                  const all = ids.every((id) => picked.has(id));
                  return (
                    <li key={`${m.unit}|${m.title}`}>
                      <label className="flex items-center gap-3">
                        <input type="checkbox" className="size-5" checked={all} onChange={(e) => setPicked((p) => { const n = new Set(p); for (const id of ids) (e.target.checked ? n.add(id) : n.delete(id)); return n; })} data-testid="practice-module" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-foreground">{m.title}</span>
                          <span className="block text-xs text-qcm-muted">{m.unit} · {m.lessons.reduce((n, l) => n + l.count, 0)} <T>questions</T></span>
                        </span>
                      </label>
                      <ul className="mt-1 flex flex-col gap-1 pl-8">
                        {m.lessons.map((l) => (
                          <li key={l.lessonId}>
                            <label className="flex items-center gap-2 text-sm text-foreground">
                              <input type="checkbox" className="size-4" checked={picked.has(l.lessonId)} onChange={(e) => setPicked((p) => { const n = new Set(p); (e.target.checked ? n.add(l.lessonId) : n.delete(l.lessonId)); return n; })} data-testid="practice-lesson" />
                              <span className="min-w-0 flex-1 truncate">{l.lessonTitle}</span>
                              <span className="text-xs text-qcm-muted">{l.count}</span>
                            </label>
                          </li>
                        ))}
                      </ul>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section className="mt-4 rounded-2xl border border-qcm-line bg-card p-4 dark:border-white/10">
              <p className="text-sm font-semibold text-foreground"><T>How many questions?</T></p>
              <div className="mt-2 flex flex-wrap gap-2">
                {SIZES.map((n) => (
                  <button key={n} type="button" aria-pressed={size === n} onClick={() => setSize(n)} className={cn("rounded-full px-4 py-1.5 text-sm font-semibold", size === n ? "bg-qcm-blue text-white" : "border border-qcm-line text-foreground dark:border-white/15")} data-testid={`size-${n}`}>
                    {n === 0 ? <T>All</T> : n}
                  </button>
                ))}
              </div>
              <label className="mt-3 flex items-center gap-2 text-sm text-foreground">
                <input type="checkbox" checked={random} onChange={(e) => setRandom(e.target.checked)} className="size-4" />
                <Shuffle className="size-4 text-qcm-muted" aria-hidden /> <T>Random order</T>
              </label>
            </section>

            <button type="button" disabled={picked.size === 0 || loading} onClick={() => void start()} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-qcm-blue px-4 py-3.5 text-base font-semibold text-white disabled:opacity-50" data-testid="start-offline">
              {loading ? <Loader2 className="size-5 animate-spin" aria-hidden /> : null} <T>Start</T> {pickedCount ? `(${size > 0 ? Math.min(size, pickedCount) : pickedCount})` : ""}
            </button>
          </>
        )}
        {online && <a href="/dashboard/qcm" className="mt-8 block text-center text-sm font-semibold text-qcm-blue"><T>Back to QCM</T></a>}
      </div>
    </main>
  );
}

/* ---------------------------------- runner ---------------------------------- */

function Runner({ questions, en, setEn, onExit }: { questions: OQuestion[]; en: boolean; setEn: (v: boolean) => void; onExit: () => void }) {
  const [i, setI] = useState(0);
  const [picks, setPicks] = useState<Record<string, Set<string>>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [done, setDone] = useState(false);
  const [img, setImg] = useState<string | null>(null);
  const [expl, setExpl] = useState<string>("");
  const q = questions[i];
  const pick = (fr: string | null, eng: string | null) => (en && eng ? eng : fr ?? "");
  const mine = picks[q.id] ?? new Set<string>();
  const isChecked = !!checked[q.id];
  const g = isChecked ? grade(q, mine) : null;

  // the saved picture (and pictures inside the explanation) from the phone
  useEffect(() => {
    let alive = true;
    setImg(null);
    if (q.imageUrl) void pictureUrl(q.imageUrl).then((u) => alive && setImg(u));
    const html = pick(q.explanation, q.explanationEn);
    void (async () => {
      let out = html;
      for (const m of html.matchAll(/<img[^>]+src="([^"]+)"/gi)) out = out.replace(m[1], await pictureUrl(m[1]));
      if (alive) setExpl(out);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.id, en]);

  const toggle = (id: string) => {
    if (isChecked) return;
    const n = new Set(mine);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setPicks({ ...picks, [q.id]: n });
  };

  const results = questions.map((x) => grade(x, picks[x.id] ?? new Set()));
  const count = (k: Grade) => results.filter((r) => r === k).length;
  const score = Math.round(
    (100 *
      questions.reduce((sum, x) => {
        const p = picks[x.id] ?? new Set<string>();
        const right = x.options.filter((o) => o.isCorrect).length;
        const r = grade(x, p);
        return sum + (r === "right" ? 1 : r === "partial" ? p.size / Math.max(1, right) : 0);
      }, 0)) /
      questions.length
  );

  if (done) {
    return (
      <main className="min-h-screen bg-surface px-4 py-8 dark:bg-background" data-testid="offline-result">
        <div className="mx-auto max-w-md rounded-2xl border border-qcm-line bg-card p-6 text-center dark:border-white/10">
          <p className="text-sm font-semibold uppercase tracking-wide text-qcm-muted"><T>Session complete</T></p>
          <p className="mt-2 text-5xl font-bold text-foreground" data-testid="offline-score">{score}%</p>
          <ul className="mt-5 grid grid-cols-2 gap-2 text-sm">
            <li className="rounded-lg bg-qcm-teal/10 p-2 text-qcm-teal"><T>Fully correct</T>: {count("right")}</li>
            <li className="rounded-lg bg-amber-500/10 p-2 text-amber-700"><T>Partially correct</T>: {count("partial")}</li>
            <li className="rounded-lg bg-red-500/10 p-2 text-red-700"><T>Wrong</T>: {count("wrong")}</li>
            <li className="rounded-lg bg-black/5 p-2 text-qcm-muted dark:bg-white/10"><T>Skipped</T>: {count("skipped")}</li>
          </ul>
          <p className="mt-4 text-xs text-qcm-muted"><T>Practice only: this result is not saved.</T></p>
          <div className="mt-5 flex flex-col gap-2">
            <button type="button" onClick={() => { setPicks({}); setChecked({}); setI(0); setDone(false); }} className="inline-flex items-center justify-center gap-2 rounded-lg border border-qcm-line px-4 py-2.5 text-sm font-semibold text-foreground dark:border-white/15">
              <RotateCcw className="size-4" aria-hidden /> <T>Start again</T>
            </button>
            <button type="button" onClick={onExit} className="rounded-lg bg-qcm-blue px-4 py-2.5 text-sm font-semibold text-white" data-testid="offline-exit"><T>Done</T></button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col bg-surface dark:bg-background" data-testid="offline-runner">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-qcm-line bg-card px-4 py-2 dark:border-white/10">
        <button type="button" aria-label="Exit" onClick={onExit} className="rounded-lg p-1.5 hover:bg-black/5"><X className="size-5" /></button>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-qcm-muted"><T>Question</T> {i + 1} / {questions.length}</p>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-qcm-line dark:bg-white/10"><div className="h-full bg-qcm-blue" style={{ width: `${((i + 1) * 100) / questions.length}%` }} /></div>
        </div>
        <div className="inline-flex overflow-hidden rounded-full border border-qcm-line text-xs font-bold dark:border-white/20" role="group" aria-label="Question language">
          <button type="button" aria-pressed={!en} onClick={() => setEn(false)} className={cn("px-2.5 py-1", !en ? "bg-black text-white" : "text-qcm-muted")}>FR</button>
          <button type="button" aria-pressed={en} onClick={() => setEn(true)} className={cn("px-2.5 py-1", en ? "bg-black text-white" : "text-qcm-muted")}>EN</button>
        </div>
      </header>

      <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-5">
        <div className="flex flex-wrap gap-2 text-[11px] font-semibold uppercase tracking-wide text-qcm-muted">
          {q.examYear && <span>{q.examYear}</span>}
          {q.options.filter((o) => o.isCorrect).length > 1 && <span className="text-qcm-teal"><T>Select all that apply</T></span>}
        </div>
        <h2 className="mt-2 text-lg font-semibold leading-snug text-foreground" data-testid="offline-prompt">{pick(q.prompt, q.promptEn)}</h2>
        {img && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={img} alt="" className="mt-3 max-h-72 w-full rounded-lg object-contain" data-testid="offline-img" />
        )}
        <div className="mt-4 flex flex-col gap-2.5">
          {q.options.map((o, k) => {
            const picked = mine.has(o.id);
            // after Check: green = right and ticked, yellow = right but missed (partly right answer), red = wrong tick
            const missedPartial = isChecked && o.isCorrect && !picked && g === "partial";
            const right = isChecked && o.isCorrect && !missedPartial;
            const wrong = isChecked && picked && !o.isCorrect;
            return (
              <button
                key={o.id}
                type="button"
                onClick={() => toggle(o.id)}
                disabled={isChecked}
                data-testid={`offline-option-${k}`}
                className={cn(
                  "flex items-center gap-3 rounded-xl border p-3 text-left text-[15px]",
                  right && "border-qcm-teal bg-qcm-teal/10",
                  missedPartial && "border-amber-400 bg-amber-400/15",
                  wrong && "border-qcm-danger bg-qcm-danger/10",
                  !isChecked && picked && "border-black bg-qcm-tintbg dark:border-white/60",
                  !isChecked && !picked && "border-qcm-line dark:border-white/15",
                  isChecked && !right && !wrong && !missedPartial && "border-qcm-line opacity-60 dark:border-white/15"
                )}
              >
                <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold", right ? "border-qcm-teal bg-qcm-teal text-white" : missedPartial ? "border-amber-400 bg-amber-400 text-black" : wrong ? "border-qcm-danger bg-qcm-danger text-white" : picked ? "border-black bg-black text-white" : "border-qcm-line")}>
                  {LETTERS[k]}
                </span>
                <span className="min-w-0 flex-1 font-medium text-foreground">{pick(o.text, o.textEn)}</span>
                {missedPartial && <span className="text-xs font-semibold text-amber-700"><T>Correct, not picked</T></span>}
              </button>
            );
          })}
        </div>

        {isChecked && (
          <div className="mt-4" data-testid="offline-feedback">
            <p className={cn("text-sm font-bold", g === "right" ? "text-qcm-teal" : g === "partial" ? "text-amber-700" : "text-red-700")}>
              {g === "right" ? <T>Fully correct</T> : g === "partial" ? <T>Partially correct</T> : g === "wrong" ? <T>Wrong</T> : <T>Not answered</T>}
            </p>
            {expl && (
              <div className="mt-2 rounded-lg border border-qcm-blue/20 bg-qcm-blue/5 p-3">
                <p className="mb-1 text-xs font-bold uppercase tracking-wide text-qcm-blue"><T>Explanation</T></p>
                <div className="prose prose-sm max-w-none text-foreground [&_img]:max-w-full [&_img]:rounded-lg" dangerouslySetInnerHTML={{ __html: expl }} />
              </div>
            )}
          </div>
        )}
      </div>

      <footer className="sticky bottom-0 flex items-center gap-2 border-t border-qcm-line bg-card px-4 py-3 dark:border-white/10">
        <button type="button" disabled={i === 0} onClick={() => setI(i - 1)} className="rounded-lg border border-qcm-line p-2.5 disabled:opacity-40 dark:border-white/15" aria-label="Previous"><ArrowLeft className="size-5" /></button>
        {!isChecked ? (
          <button type="button" onClick={() => setChecked({ ...checked, [q.id]: true })} className="flex-1 rounded-lg bg-qcm-blue px-4 py-2.5 text-sm font-semibold text-white" data-testid="offline-check">
            <Check className="mr-1 inline size-4" aria-hidden /> {mine.size ? <T>Check</T> : <T>Show the answer</T>}
          </button>
        ) : i < questions.length - 1 ? (
          <button type="button" onClick={() => setI(i + 1)} className="flex-1 rounded-lg bg-qcm-blue px-4 py-2.5 text-sm font-semibold text-white" data-testid="offline-next">
            <T>Next Question</T> <ArrowRight className="ml-1 inline size-4" aria-hidden />
          </button>
        ) : (
          <button type="button" onClick={() => setDone(true)} className="flex-1 rounded-lg bg-black px-4 py-2.5 text-sm font-semibold text-white dark:bg-white dark:text-black" data-testid="offline-finish">
            <T>Finish & See Score</T>
          </button>
        )}
      </footer>
    </main>
  );
}
