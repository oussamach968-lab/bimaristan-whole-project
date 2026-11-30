"use client";

import { useMemo, useState } from "react";

import { STUDENT_STEPS, dzd, earning } from "@/lib/b2b";
import { useT } from "@/components/i18n/lang-provider";

/**
 * "Enter your price → see what you keep." Horizontal stacked bars, one per number of
 * students (you keep / Bimaristan), plus the same numbers as a table.
 */
export function EarningsCalculator({ pct, what, defaultPrice }: { pct: number; what: "course" | "ebook"; defaultPrice: number }) {
  const t = useT();
  const [price, setPrice] = useState(String(defaultPrice));
  const [custom, setCustom] = useState("");
  const [hover, setHover] = useState<number | null>(null);
  const p = Math.max(0, Math.min(1_000_000, Math.floor(Number(price.replace(/\D/g, "")) || 0)));
  const c = Math.floor(Number(custom.replace(/\D/g, "")) || 0);
  const steps = useMemo(() => {
    const s = new Set(STUDENT_STEPS);
    if (c > 0 && c <= 100000) s.add(c);
    return Array.from(s).sort((a, b) => a - b);
  }, [c]);
  const rows = steps.map((n) => earning(p, n, pct));
  const max = Math.max(1, ...rows.map((r) => r.gross));
  const one = earning(p, 1, pct);

  return (
    <div className="rounded-2xl border border-qcm-line bg-card p-4 dark:border-white/10 sm:p-5" data-testid="earnings">
      <p className="font-semibold text-foreground">{t("How much you make")}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium text-foreground">
          {what === "course" ? t("Your price for one course (DA)") : t("Your price for one ebook (DA)")}
          <input inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground outline-none focus:border-qcm-blue dark:border-white/15" data-testid="calc-price" />
        </label>
        <label className="text-sm font-medium text-foreground">
          {t("Your number of students (optional)")}
          <input inputMode="numeric" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="e.g. 320" className="mt-1 h-11 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground outline-none focus:border-qcm-blue dark:border-white/15" data-testid="calc-students" />
        </label>
      </div>
      <p className="mt-3 text-sm text-foreground" data-testid="calc-one">
        {t("Each sale: you keep {you}, Bimaristan keeps {ours} ({pct}%).", { you: dzd(one.yours), ours: dzd(one.ours), pct })}
      </p>

      {/* legend */}
      <div className="mt-4 flex flex-wrap gap-4 text-xs text-qcm-muted dark:text-muted-foreground" aria-hidden>
        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-[#0f9d6b] dark:bg-[#22a376]" />{t("You keep")}</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-[#3b5bdb] dark:bg-[#6f86ea]" />{t("Bimaristan ({pct}%)", { pct })}</span>
      </div>

      <ul className="mt-2 flex flex-col gap-2" aria-label={t("What you make for each number of students")} data-testid="calc-chart">
        {rows.map((r, i) => {
          const w = (r.gross / max) * 100;
          const youW = r.gross ? (r.yours / r.gross) * w : 0;
          const oursW = w - youW;
          const mine = r.students === c;
          return (
            <li
              key={r.students}
              className="relative grid grid-cols-[72px_minmax(0,1fr)] items-center gap-2 sm:grid-cols-[96px_minmax(0,1fr)_140px]"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              tabIndex={0}
              data-testid="calc-bar"
            >
              <span className={`text-right text-xs tabular-nums ${mine ? "font-bold text-foreground" : "text-qcm-muted dark:text-muted-foreground"}`}>
                {t("{n} students", { n: r.students.toLocaleString("fr-DZ") })}
              </span>
              <span className="relative flex h-5 items-stretch" aria-hidden>
                {/* hit target bigger than the bar */}
                <span className="absolute inset-y-[-6px] left-0 right-0" />
                <span className="rounded-l-[4px] bg-[#0f9d6b] dark:bg-[#22a376]" style={{ width: `${youW}%` }} />
                {oursW > 0 && <span className="ml-[2px] rounded-r-[4px] bg-[#3b5bdb] dark:bg-[#6f86ea]" style={{ width: `calc(${oursW}% - 2px)` }} />}
              </span>
              <span className="col-start-2 text-xs font-semibold tabular-nums text-foreground sm:col-start-3 sm:text-right">{dzd(r.yours)}</span>
              {hover === i && (
                <span role="tooltip" className="pointer-events-none absolute -top-14 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border border-qcm-line bg-card px-3 py-1.5 text-xs shadow-lg dark:border-white/15">
                  <span className="block font-semibold text-foreground">{t("{n} students", { n: r.students.toLocaleString("fr-DZ") })} · {dzd(r.gross)}</span>
                  <span className="text-qcm-muted">{t("You keep")} {dzd(r.yours)} · Bimaristan {dzd(r.ours)}</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-medium text-qcm-blue">{t("See the numbers as a table")}</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-xs tabular-nums" data-testid="calc-table">
            <thead className="text-left text-qcm-muted">
              <tr>
                <th className="py-1 pr-2">{t("Students")}</th>
                <th className="py-1 pr-2 text-right">{t("Total sales")}</th>
                <th className="py-1 pr-2 text-right">Bimaristan ({pct}%)</th>
                <th className="py-1 text-right">{t("You keep")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.students} className="border-t border-qcm-line dark:border-white/10">
                  <td className="py-1 pr-2">{r.students.toLocaleString("fr-DZ")}</td>
                  <td className="py-1 pr-2 text-right">{dzd(r.gross)}</td>
                  <td className="py-1 pr-2 text-right">{dzd(r.ours)}</td>
                  <td className="py-1 text-right font-semibold">{dzd(r.yours)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
