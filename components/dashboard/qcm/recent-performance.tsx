"use client";

import { Activity, Download, SlidersHorizontal } from "lucide-react";

import { cn } from "@/lib/utils";
import type { HomePerfRow } from "@/lib/qcm-home-loader";

import { T, useT } from "@/components/i18n/lang-provider";
function ScorePill({ score, tone }: { score: number; tone: "teal" | "neutral" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-3 py-1.5 text-lg font-extrabold",
        tone === "teal"
          ? "bg-qcm-teal/10 text-qcm-teal"
          : "bg-qcm-ink/5 text-qcm-ink dark:bg-white/10 dark:text-foreground"
      )}
    >
      {score}%
    </span>
  );
}

/** Figma node 75:2199 — "Recent Performance" section with table + footer. */
export function RecentPerformance({ rows }: { rows: HomePerfRow[] }) {
  const tUi = useT();
  return (
    <section className="font-inter">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-qcm-ink dark:text-foreground">
          <T>Recent Performance</T>
        </h2>
        <button
          type="button"
          aria-label={tUi("Filter")}
          className="rounded-full p-2 text-qcm-muted hover:bg-qcm-tintbg dark:hover:bg-white/5 dark:text-muted-foreground"
        >
          <SlidersHorizontal className="size-4" aria-hidden />
        </button>
      </div>

      {rows.length === 0 ? (
        <div className="mt-6 rounded-3xl border border-dashed border-qcm-line p-10 text-center text-sm text-qcm-muted dark:border-white/15 dark:text-foreground/60">
          <T>No sessions yet — finish a QCM session and your results will show here.</T>
        </div>
      ) : (
      <div className="mt-6 overflow-hidden rounded-3xl border border-qcm-line bg-card shadow-[0px_1px_2px_0px_rgba(0,0,0,0.05)] dark:border-white/10">
        {/* Table (sm+) */}
        <table className="hidden w-full sm:table">
          <thead>
            <tr className="border-b border-qcm-line bg-qcm-tintbg text-qcm-muted dark:border-white/10 dark:bg-white/5 dark:text-muted-foreground">
              <th className="px-6 py-4 text-left text-base font-bold uppercase tracking-wider">
                <T>Session Topic</T>
              </th>
              <th className="px-6 py-4 text-center text-base font-bold uppercase tracking-wider">
                <T>Date</T>
              </th>
              <th className="px-6 py-4 text-center text-base font-bold uppercase tracking-wider">
                <T>Qs</T>
              </th>
              <th className="px-6 py-4 text-right text-base font-bold uppercase tracking-wider">
                <T>Score</T>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const Icon = Activity;
              return (
                <tr
                  key={r.id}
                  className={cn(
                    i > 0 && "border-t border-qcm-line dark:border-white/10"
                  )}
                >
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-4">
                      <span className="flex size-10 items-center justify-center rounded-full bg-tint text-qcm-blue">
                        <Icon className="size-5" strokeWidth={1.75} aria-hidden />
                      </span>
                      <div>
                        <p className="text-base font-bold text-qcm-ink dark:text-foreground">
                          <T>{r.topic}</T>
                        </p>
                        <p className="text-[11px] uppercase text-qcm-muted dark:text-foreground/60">
                          <T>QCM Session</T>
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-center text-base font-medium text-qcm-muted dark:text-foreground/70">
                    <T>{r.date}</T>
                  </td>
                  <td className="px-6 py-4 text-center text-base font-bold text-qcm-muted dark:text-foreground/70">
                    {r.questions}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <ScorePill score={r.score} tone={r.tone} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* Stacked (mobile) */}
        <ul className="divide-y divide-qcm-line sm:hidden dark:divide-white/10">
          {rows.map((r) => {
            const Icon = Activity;
            return (
              <li key={r.id} className="flex items-center gap-3 p-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-tint text-qcm-blue">
                  <Icon className="size-5" strokeWidth={1.75} aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-qcm-ink dark:text-foreground">
                    <T>{r.topic}</T>
                  </p>
                  <p className="text-[11px] uppercase text-qcm-muted dark:text-foreground/60">
                    <T>{r.date}</T> · {r.questions} <T>Qs</T>
                  </p>
                </div>
                <ScorePill score={r.score} tone={r.tone} />
              </li>
            );
          })}
        </ul>

        {/* Footer */}
        <div className="flex justify-center bg-qcm-tintbg p-6 dark:bg-white/5">
          <button
            type="button"
            className="inline-flex items-center gap-4 rounded-full border border-qcm-line bg-card px-6 py-[11px] text-sm font-bold text-qcm-blue transition-colors hover:bg-qcm-blue/5 dark:border-white/10"
          >
            <Download className="size-3" aria-hidden />
            <T>Download Detailed Performance History</T>
          </button>
        </div>
      </div>
      )}
    </section>
  );
}
