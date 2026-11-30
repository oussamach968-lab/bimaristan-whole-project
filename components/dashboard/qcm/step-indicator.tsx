"use client";

import { cn } from "@/lib/utils";
import { sessionSteps } from "@/lib/qcm-data";

import { T } from "@/components/i18n/lang-provider";
/** Figma node 75:2324 — 3-step progress indicator (Configuration active). */
export function StepIndicator({ current }: { current: number }) {
  return (
    <div className="mx-auto flex max-w-[760px] items-start justify-between font-inter">
      {sessionSteps.map((label, i) => {
        const active = i === current;
        const done = i < current;
        const isLast = i === sessionSteps.length - 1;

        return (
          <div key={label} className="flex flex-1 items-start last:flex-none">
            <div className="flex flex-col items-center">
              <span
                className={cn(
                  "flex size-10 items-center justify-center rounded-full text-base font-bold ring-offset-2",
                  active &&
                    "bg-qcm-blue text-white ring-2 ring-qcm-blue ring-offset-background",
                  done && "bg-qcm-blue text-white",
                  !active && !done && "bg-qcm-step text-qcm-muted dark:text-muted-foreground dark:bg-white/10"
                )}
              >
                {i + 1}
              </span>
              <span
                className={cn(
                  "mt-2 whitespace-nowrap text-xs font-semibold",
                  active || done ? "text-qcm-blue" : "text-qcm-muted dark:text-muted-foreground"
                )}
              >
                <T>{label}</T>
              </span>
            </div>

            {!isLast && (
              <div
                className={cn(
                  "mx-2 mt-5 h-0.5 flex-1 rounded-full",
                  done ? "bg-qcm-blue" : "bg-qcm-line"
                )}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
