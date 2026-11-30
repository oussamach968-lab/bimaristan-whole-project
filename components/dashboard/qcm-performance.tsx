"use client";

import { motion, useReducedMotion } from "framer-motion";

import { EASE } from "@/components/shared/motion";

import { T, useT } from "@/components/i18n/lang-provider";
/**
 * Figma node 46:201 — "QcM Performance" card. Renders a real weekly bar chart
 * of average score per weekday from the student's attempts.
 */
export function QcmPerformance({ data }: { data: { day: string; value: number }[] }) {
  const tUi = useT();
  const reduce = useReducedMotion();
  const max = 100;
  const weeklyPerformance = data;

  return (
    <section
      aria-label={tUi("QcM performance")}
      className="hairline flex h-full flex-col rounded-card border bg-card p-6 shadow-card sm:p-8"
    >
      <h3 className="text-xl font-medium text-ink dark:text-foreground sm:text-body-lg">
        <T>QcM Performance</T>
      </h3>

      <div className="relative mt-8 flex-1">
        {/* Gridlines */}
        <div className="absolute inset-0 flex flex-col justify-between">
          {[0, 1, 2, 3].map((g) => (
            <div
              key={g}
              className="h-px w-full bg-black/10 dark:bg-white/10"
            />
          ))}
        </div>

        {/* Bars */}
        <div className="relative flex h-[220px] items-stretch justify-between gap-2 px-1">
          {weeklyPerformance.map((d, i) => (
            <div
              key={d.day}
              className="flex h-full flex-1 flex-col items-center justify-end"
            >
              <motion.div
                className="w-full max-w-[34px] rounded-t-[4px] bg-primary"
                initial={reduce ? false : { height: 0 }}
                animate={{ height: `${(d.value / max) * 100}%` }}
                transition={{ duration: 0.6, ease: EASE, delay: i * 0.06 }}
                title={`${d.day}: ${d.value}%`}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Axis */}
      <div className="mt-3 flex justify-between border-t border-black/10 px-1 pt-2 dark:border-white/10">
        {weeklyPerformance.map((d) => (
          <span
            key={d.day}
            className="flex-1 text-center text-[15px] font-medium text-ink dark:text-foreground"
          >
            <T>{d.day}</T>
          </span>
        ))}
      </div>
    </section>
  );
}
