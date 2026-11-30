"use client";

import { cn } from "@/lib/utils";

import { T } from "@/components/i18n/lang-provider";
type StudyData = {
  total: number;
  caption: string;
  bars: number[];
  highlightIndex: number;
};

/** Figma node 94:3366 — "Study Activity" widget, wired to real QCM activity
 *  (questions answered per weekday this week). */
export function StudyActivityWidget({ data }: { data: StudyData }) {
  const a = data;
  const weekdays = ["M", "T", "W", "T", "F", "S", "S"];
  return (
    <aside className="relative h-fit overflow-hidden rounded-2xl border border-qcm-line/30 bg-card p-[25px] font-inter shadow-[0px_1px_2px_0px_rgba(0,0,0,0.05)] dark:border-white/10">
      <h2 className="text-xl font-semibold text-qcm-ink dark:text-foreground">
        <T>Study Activity</T>
      </h2>

      <div className="mt-6">
        <p className="text-[28px] font-bold leading-tight text-foreground">
          {a.total}
        </p>
        <p className="text-xs uppercase tracking-wider text-qcm-muted dark:text-foreground/60">
          <T>{a.caption}</T>
        </p>
      </div>

      {/* Mini bar chart: questions per weekday */}
      <div className="mt-6 flex h-20 items-end justify-between gap-1.5">
        {a.bars.map((h, i) => (
          <div key={i} className="flex flex-1 flex-col items-center gap-1">
            <div className="flex h-16 w-full items-end justify-center">
              <div
                className={cn(
                  "w-[18px] rounded-t-sm",
                  i === a.highlightIndex ? "bg-qcm-blue" : "bg-[#316bf3]/20"
                )}
                style={{ height: `${Math.max(4, h)}%` }}
              />
            </div>
            <span className="text-[10px] text-qcm-muted dark:text-foreground/50">
              <T>{weekdays[i]}</T>
            </span>
          </div>
        ))}
      </div>

      {a.total === 0 && (
        <p className="mt-3 text-center text-xs text-qcm-muted dark:text-foreground/60">
          <T>No sessions yet this week</T>
        </p>
      )}
    </aside>
  );
}
