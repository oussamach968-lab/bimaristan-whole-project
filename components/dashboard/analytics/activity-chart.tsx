"use client";

import { useState } from "react";
import { Minus, TrendingDown, TrendingUp } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  CHART_PERIODS,
  DEFAULT_CHART_PERIOD,
  type ChartPeriod,
} from "@/lib/qcm-analytics-config";
import { formatDayLabel, formatShortDay, type SeriesModel } from "@/lib/qcm-analytics-calc";
import { AnalyticsCard } from "./analytics-card";

import { T, useT } from "@/components/i18n/lang-provider";
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function trendText(s: SeriesModel, period: number): string {
  const prev = `the previous ${period} days`;
  switch (s.trend) {
    case "none":
      return `No answers in the last ${period} days or ${prev}.`;
    case "same":
      return `Same as ${prev} (${s.previousTotal}).`;
    case "up":
      return s.trendPct === null
        ? `Up from 0 in ${prev}.`
        : `Up ${s.trendPct}% from ${prev} (${s.previousTotal}).`;
    case "down":
      return s.total === 0
        ? `Nothing in the last ${period} days, down from ${s.previousTotal} in ${prev}.`
        : `Down ${Math.abs(s.trendPct ?? 0)}% from ${prev} (${s.previousTotal}).`;
  }
}

export function ActivityChart({
  series,
}: {
  series: Record<ChartPeriod, SeriesModel>;
}) {
  const tUi = useT();
  const [period, setPeriod] = useState<ChartPeriod>(DEFAULT_CHART_PERIOD);
  const s = series[period];
  const TrendIcon = s.trend === "up" ? TrendingUp : s.trend === "down" ? TrendingDown : Minus;
  const topScale = Math.max(s.max, 1);
  const labelEvery = period === 7 ? 1 : 5;

  const summary = `${plural(s.total, "answer", "answers")} in the last ${period} days, ${s.correct} fully correct, on ${plural(s.activeDays, "day", "days")}. ${trendText(s, period)}`;

  return (
    <AnalyticsCard aria-labelledby="chart-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 id="chart-title" className="text-base font-medium text-ink dark:text-foreground sm:text-lg">
            <T>Questions answered per day</T>
          </h4>
          <p className="mt-0.5 flex items-start gap-1.5 text-xs text-qcm-muted dark:text-muted-foreground">
            <TrendIcon
              className={cn(
                "mt-px size-3.5 shrink-0",
                s.trend === "up" && "text-positive-deep dark:text-positive",
                s.trend === "down" && "text-qcm-danger"
              )}
              aria-hidden
            />
            <span><T>{trendText(s, period)}</T></span>
          </p>
        </div>
        <div className="inline-flex rounded-btn border border-black/15 p-0.5 dark:border-white/15" role="group" aria-label={tUi("Chart period")}>
          {CHART_PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={period === p}
              onClick={() => setPeriod(p)}
              className={cn(
                "h-8 whitespace-nowrap rounded-[5px] px-3 text-xs font-medium transition-colors",
                period === p
                  ? "bg-primary text-white"
                  : "text-ink hover:bg-black/5 dark:text-foreground dark:hover:bg-white/10"
              )}
            >
              {p} <T>days</T>
            </button>
          ))}
        </div>
      </div>

      {s.total === 0 ? (
        <p className="mt-6 rounded-md bg-black/[0.04] px-4 py-8 text-center text-sm text-qcm-muted dark:bg-white/[0.06] dark:text-muted-foreground">
          <T>No answers in the last </T>{period} <T>days. Answer a few questions and the bars appear here.</T>
        </p>
      ) : (
        <>
          <div role="img" aria-label={summary} className="relative mt-5">
            <div className="absolute inset-x-0 top-0 flex h-[140px] flex-col justify-between" aria-hidden>
              {[0, 1, 2].map((g) => (
                <div key={g} className="h-px w-full bg-black/10 dark:bg-white/10" />
              ))}
            </div>
            <div
              className={cn("relative flex h-[140px] items-end", period === 7 ? "gap-2" : "gap-[3px]")}
              aria-hidden
            >
              {s.points.map((p) => {
                const total = (p.answered / topScale) * 100;
                const correct = p.answered ? (p.correct / p.answered) * 100 : 0;
                return (
                  <div
                    key={p.date}
                    title={`${formatDayLabel(p.date)}: ${plural(p.answered, "answer", "answers")}, ${p.correct} fully correct`}
                    className="flex h-full min-w-0 flex-1 items-end"
                  >
                    {p.answered > 0 ? (
                      <div
                        className="relative w-full overflow-hidden rounded-t-[3px] bg-primary/30"
                        style={{ height: `${Math.max(total, 4)}%` }}
                      >
                        <div
                          className="absolute inset-x-0 bottom-0 bg-primary"
                          style={{ height: `${correct}%` }}
                        />
                      </div>
                    ) : (
                      <div className="h-[2px] w-full rounded-full bg-black/10 dark:bg-white/10" />
                    )}
                  </div>
                );
              })}
            </div>
            <div className={cn("mt-2 flex border-t border-black/10 pt-1.5 dark:border-white/10", period === 7 ? "gap-2" : "gap-[3px]")} aria-hidden>
              {s.points.map((p, i) => (
                <span
                  key={p.date}
                  className="min-w-0 flex-1 text-center text-[10px] leading-tight text-qcm-muted dark:text-muted-foreground sm:text-xs"
                >
                  <T>{(s.points.length - 1 - i) % labelEvery === 0
                    ? period === 7
                      ? formatDayLabel(p.date).slice(0, 3)
                      : formatShortDay(p.date).split(" ")[0]
                    : ""}</T>
                </span>
              ))}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-qcm-muted dark:text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-3 rounded-[3px] bg-primary/30" aria-hidden /> <T>Answered</T>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-3 rounded-[3px] bg-primary" aria-hidden /> <T>Fully correct</T>
            </span>
            <span><T>Highest day: </T>{s.max}</span>
          </div>

          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-xs font-medium text-primary">
              <T>Show the daily numbers</T>
            </summary>
            <div className="mt-2 max-h-56 overflow-auto">
              <table className="w-full min-w-[280px] text-xs">
                <caption className="sr-only"><T>Answers per day, last </T>{period} <T>days</T></caption>
                <thead>
                  <tr className="border-b border-black/10 text-left text-qcm-muted dark:border-white/10 dark:text-muted-foreground">
                    <th scope="col" className="py-1.5 pr-3 font-medium"><T>Day</T></th>
                    <th scope="col" className="py-1.5 pr-3 text-right font-medium"><T>Answered</T></th>
                    <th scope="col" className="py-1.5 text-right font-medium"><T>Fully correct</T></th>
                  </tr>
                </thead>
                <tbody>
                  {[...s.points].reverse().map((p) => (
                    <tr key={p.date} className="border-b border-black/5 last:border-0 dark:border-white/5">
                      <th scope="row" className="py-1.5 pr-3 text-left font-normal text-ink dark:text-foreground"><T>{formatDayLabel(p.date)}</T></th>
                      <td className="py-1.5 pr-3 text-right tabular-nums text-ink dark:text-foreground">{p.answered}</td>
                      <td className="py-1.5 text-right tabular-nums text-ink dark:text-foreground">{p.correct}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </AnalyticsCard>
  );
}
