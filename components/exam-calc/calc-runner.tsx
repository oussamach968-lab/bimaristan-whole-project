"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Calculator, RotateCcw } from "lucide-react";

import { LETTERS, VERDICT_TEXT, type CalcKind, type CalcResult, type QuestionResult, type Verdict } from "@/lib/exam-calc";
import { calculateExam } from "@/app/exam-calculator/actions";
import { useT } from "@/components/i18n/lang-provider";

type Props = { slug: string; kind: CalcKind; choices: number; questions: number };

const VERDICT_STYLE: Record<Verdict, string> = {
  aced: "from-fuchsia-500 to-amber-400 text-white",
  doctor: "from-emerald-500 to-teal-500 text-white",
  good: "from-sky-500 to-blue-600 text-white",
  passed_elim: "from-amber-400 to-orange-500 text-white",
  rattrapage: "from-rose-500 to-red-600 text-white",
};
const VERDICT_EMOJI: Record<Verdict, string> = { aced: "🏆", doctor: "🩺", good: "👏", passed_elim: "✅", rattrapage: "📚" };

const ROW_STYLE: Record<QuestionResult["status"], string> = {
  full: "bg-emerald-500/10",
  partial: "bg-amber-400/15",
  wrong: "bg-red-500/10",
  blank: "",
  cancelled: "bg-black/5 dark:bg-white/5",
};

const fmt = (n: number) => (Math.round(n * 100) / 100).toString();

/** The answer sheet: pick your letters per question, then calculate. */
export function CalcRunner({ slug, kind, choices, questions }: Props) {
  const t = useT();
  const letters = LETTERS.slice(0, choices).split("");
  const store = `bm_calc_${slug}`;
  const [mine, setMine] = useState<string[]>(() => Array(questions).fill(""));
  const [result, setResult] = useState<CalcResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(store) ?? "null") as string[] | null;
      if (Array.isArray(saved)) setMine(Array.from({ length: questions }, (_, i) => String(saved[i] ?? "")));
    } catch {
      /* nothing saved */
    }
  }, [store, questions]);

  const save = (next: string[]) => {
    setMine(next);
    try {
      localStorage.setItem(store, JSON.stringify(next));
    } catch {
      /* private mode */
    }
  };

  const pick = (q: number, l: string) => {
    const cur = mine[q];
    let v: string;
    if (kind === "scq") v = cur === l ? "" : l;
    else v = (cur.includes(l) ? cur.replace(l, "") : cur + l).split("").sort().join("");
    const next = mine.slice();
    next[q] = v;
    save(next);
    if (result) setResult(null);
  };

  const answered = mine.filter(Boolean).length;

  const calculate = () =>
    start(async () => {
      setError(null);
      const r = await calculateExam(slug, mine);
      if (!r.ok) return setError(t(r.error));
      setResult(r.result);
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    });

  const reset = () => {
    if (!window.confirm(t("Clear all your answers?"))) return;
    save(Array(questions).fill(""));
    setResult(null);
  };

  const partialPoints = result ? result.questions.filter((q) => q.status === "partial").reduce((s, q) => s + q.points, 0) : 0;

  return (
    <div>
      <p className="mb-4 rounded-xl bg-qcm-blue/5 p-3 text-sm text-foreground">
        {kind === "mcq"
          ? t("MCQ: pick every letter you chose. All the right letters = 1 point; only some of the right letters (and no wrong one) = part of the point; any wrong letter = 0.")
          : t("SCQ: pick the one letter you chose. The right letter = 1 point.")}
      </p>

      <ol className="grid gap-2 sm:grid-cols-2" data-testid="calc-sheet">
        {mine.map((v, i) => (
          <li key={i} className="flex items-center gap-3 rounded-xl border border-qcm-line bg-card px-3 py-2 dark:border-white/10" data-testid="calc-q">
            <span className="w-8 shrink-0 text-right font-mono text-sm font-bold text-qcm-muted">{i + 1}.</span>
            <div className="flex flex-wrap gap-1.5">
              {letters.map((l) => {
                const on = v.includes(l);
                return (
                  <button
                    key={l}
                    type="button"
                    aria-pressed={on}
                    aria-label={t("Question {n}, answer {l}", { n: i + 1, l })}
                    onClick={() => pick(i, l)}
                    className={`size-10 ${kind === "scq" ? "rounded-full" : "rounded-lg"} border text-sm font-bold transition-colors ${on ? "border-qcm-blue bg-qcm-blue text-white" : "border-qcm-line text-foreground hover:border-qcm-blue dark:border-white/15"}`}
                    data-testid={`pick-${i + 1}-${l}`}
                  >
                    {l}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ol>

      <div className="sticky bottom-0 z-30 -mx-4 mt-4 border-t border-qcm-line bg-surface/95 px-4 py-3 backdrop-blur dark:border-white/10 dark:bg-background/95 sm:mx-0 sm:rounded-xl sm:border">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-qcm-muted" data-testid="calc-answered">{t("{a} / {n} answered", { a: answered, n: questions })}</span>
          <button type="button" onClick={reset} className="inline-flex items-center gap-1 text-sm font-medium text-qcm-muted hover:text-foreground">
            <RotateCcw className="size-4" aria-hidden /> {t("Clear")}
          </button>
          <button
            type="button"
            onClick={calculate}
            disabled={pending}
            className="ml-auto inline-flex items-center gap-2 rounded-xl bg-qcm-blue px-6 py-3 text-sm font-bold text-white disabled:opacity-60"
            data-testid="calc-go"
          >
            <Calculator className="size-4" aria-hidden /> {pending ? t("Calculating…") : t("Calculate")}
          </button>
        </div>
        {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      </div>

      {result && (
        <div ref={resultRef} className="mt-8 scroll-mt-20" data-testid="calc-result">
          <div className={`rounded-3xl bg-gradient-to-br p-6 text-center shadow-lg sm:p-8 ${VERDICT_STYLE[result.verdict]}`}>
            <p className="text-sm font-semibold uppercase tracking-wide opacity-90">{t("Your mark")}</p>
            <p className="mt-1 text-6xl font-black tabular-nums" data-testid="calc-mark">
              {fmt(result.mark)}<span className="text-3xl opacity-80">/20</span>
            </p>
            <p className="mt-3 text-xl font-bold" data-testid="calc-verdict" data-verdict={result.verdict}>
              {VERDICT_EMOJI[result.verdict]} {t(VERDICT_TEXT[result.verdict])}
            </p>
            <p className="mt-2 text-sm opacity-90">{t("{p} points out of {n}", { p: fmt(result.points), n: result.total })}</p>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5" data-testid="calc-stats">
            <Stat label={t("Fully correct")} value={String(result.full)} cls="text-emerald-600" id="full" />
            <Stat label={t("Partly correct")} value={String(result.partial)} sub={result.partial ? t("+{p} points", { p: fmt(partialPoints) }) : undefined} cls="text-amber-600" id="partial" />
            <Stat label={t("Wrong")} value={String(result.wrong)} cls="text-red-600" id="wrong" />
            <Stat label={t("Not answered")} value={String(result.blank)} cls="text-qcm-muted" id="blank" />
            {result.cancelled > 0 && <Stat label={t("Cancelled (point given)")} value={String(result.cancelled)} cls="text-foreground" id="cancelled" />}
          </dl>

          <h2 className="mt-8 text-xl font-bold text-foreground">{t("Your answers vs. the correction")}</h2>
          <div className="mt-3 overflow-x-auto rounded-xl border border-qcm-line dark:border-white/10">
            <table className="w-full text-sm" data-testid="calc-compare">
              <thead className="bg-black/5 text-left text-xs uppercase text-qcm-muted dark:bg-white/5">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">{t("Your answer")}</th>
                  <th className="px-3 py-2">{t("Correction")}</th>
                  <th className="hidden px-3 py-2 sm:table-cell">{t("Result")}</th>
                  <th className="px-3 py-2 text-right">{t("Points")}</th>
                </tr>
              </thead>
              <tbody>
                {result.questions.map((q) => (
                  <tr key={q.n} className={`border-t border-qcm-line dark:border-white/10 ${ROW_STYLE[q.status]}`} data-testid="calc-row" data-status={q.status}>
                    <td className="px-3 py-2 font-mono font-bold text-qcm-muted">{q.n}</td>
                    <td className="px-3 py-2"><Letters value={q.mine} correct={q.correct} mineSide /></td>
                    <td className="px-3 py-2">{q.correct === "X" ? <span className="text-qcm-muted">{t("Cancelled")}</span> : <Letters value={q.correct} correct={q.correct} picked={q.mine} />}</td>
                    <td className="hidden px-3 py-2 font-semibold sm:table-cell">{t(STATUS_TEXT[q.status])}</td>
                    <td className="px-3 py-2 text-right font-mono">{fmt(q.points)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-qcm-muted">
            {t("Green = right letter you picked · Yellow = right letter you missed · Red = wrong letter you picked.")}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} className="rounded-xl border border-qcm-line px-4 py-2.5 text-sm font-semibold text-foreground dark:border-white/15">
              {t("Change my answers")}
            </button>
            <Link href="/exam-calculator" className="rounded-xl border border-qcm-line px-4 py-2.5 text-sm font-semibold text-foreground dark:border-white/15">
              {t("Another exam")}
            </Link>
            <Link href="/login" className="rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-white dark:bg-white dark:text-black">
              {t("Practise with Bimaristan MCQs")}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

const STATUS_TEXT: Record<QuestionResult["status"], string> = {
  full: "Correct",
  partial: "Partly correct",
  wrong: "Wrong",
  blank: "Not answered",
  cancelled: "Cancelled",
};

function Stat({ label, value, sub, cls, id }: { label: string; value: string; sub?: string; cls: string; id: string }) {
  return (
    <div className="rounded-xl border border-qcm-line bg-card p-3 text-center dark:border-white/10" data-testid={`stat-${id}`}>
      <dd className={`text-2xl font-black tabular-nums ${cls}`}>{value}</dd>
      <dt className="text-xs font-medium text-qcm-muted">{label}</dt>
      {sub && <p className="text-xs font-semibold text-amber-600">{sub}</p>}
    </div>
  );
}

/** Letters coloured: green = right & picked, yellow = right & missed, red = picked but wrong. */
function Letters({ value, correct, picked, mineSide }: { value: string; correct: string; picked?: string; mineSide?: boolean }) {
  if (!value) return <span className="text-qcm-muted">—</span>;
  const right = new Set(correct === "X" ? [] : correct.split(""));
  return (
    <span className="inline-flex gap-1">
      {value.split("").map((l) => {
        let c = "bg-black/5 text-foreground dark:bg-white/10";
        if (correct !== "X") {
          if (mineSide) c = right.has(l) ? "bg-emerald-500 text-white" : "bg-red-500 text-white";
          else c = picked?.includes(l) ? "bg-emerald-500 text-white" : "bg-amber-400 text-black";
        }
        return (
          <span key={l} className={`inline-flex size-6 items-center justify-center rounded text-xs font-bold ${c}`}>
            {l}
          </span>
        );
      })}
    </span>
  );
}
