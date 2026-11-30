"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertCircle, CheckCircle2, Hourglass } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  MODULES_PREVIEW_COUNT,
  WEAK_MODULE_MAX_ACCURACY,
  WEAK_MODULE_MIN_ANSWERS,
} from "@/lib/qcm-analytics-config";
import type { ModuleStat } from "@/lib/qcm-analytics-calc";
import { AnalyticsCard } from "./analytics-card";

import { T } from "@/components/i18n/lang-provider";
const BADGE = {
  weak: {
    label: "Needs revision",
    Icon: AlertCircle,
    cls: "bg-qcm-danger/10 text-qcm-danger",
    bar: "bg-qcm-danger",
  },
  ok: {
    label: "On track",
    Icon: CheckCircle2,
    cls: "bg-qcm-teal/10 text-qcm-teal",
    bar: "bg-qcm-teal",
  },
  insufficient: {
    label: "Not enough data yet",
    Icon: Hourglass,
    cls: "bg-black/[0.06] text-qcm-muted dark:bg-white/10 dark:text-muted-foreground",
    bar: "bg-qcm-muted/60",
  },
} as const;

export function ModulePerformance({ modules }: { modules: ModuleStat[] }) {
  const [all, setAll] = useState(false);
  const weakCount = modules.filter((m) => m.status === "weak").length;
  const visible = all ? modules : modules.slice(0, MODULES_PREVIEW_COUNT);

  return (
    <AnalyticsCard aria-labelledby="modules-title" className="flex flex-col">
      <h4 id="modules-title" className="text-base font-medium text-ink dark:text-foreground sm:text-lg">
        <T>Performance by module</T>
      </h4>
      <p className="mt-0.5 text-xs text-qcm-muted dark:text-muted-foreground">
        {weakCount > 0
          ? `${weakCount} ${weakCount === 1 ? "module needs" : "modules need"} revision. `
          : <T>{"No module needs revision right now. "}</T>}
        <T>&ldquo;Needs revision&rdquo; = under </T>{WEAK_MODULE_MAX_ACCURACY}<T>% fully correct with at least</T>{" "}
        {WEAK_MODULE_MIN_ANSWERS} <T>answers.</T>
      </p>

      {modules.length === 0 ? (
        <p className="mt-5 rounded-md bg-black/[0.04] px-4 py-8 text-center text-sm text-qcm-muted dark:bg-white/[0.06] dark:text-muted-foreground">
          <T>Module results appear after your first answered questions.</T>
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-black/10 dark:divide-white/10">
          {visible.map((m) => {
            const b = BADGE[m.status];
            return (
              <li key={m.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-medium text-ink dark:text-foreground"><T>{m.title}</T></p>
                    {m.context ? (
                      <p className="break-words text-xs text-qcm-muted dark:text-muted-foreground"><T>{m.context}</T></p>
                    ) : null}
                  </div>
                  <span className={cn("inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-pill px-2.5 py-0.5 text-xs font-medium", b.cls)}>
                    <b.Icon className="size-3.5" aria-hidden />
                    <T>{b.label}</T>
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <div
                    role="meter"
                    aria-label={`${m.title} accuracy`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={m.accuracy}
                    aria-valuetext={`${m.accuracy}% fully correct`}
                    className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-black/10 dark:bg-white/10"
                  >
                    <div className={cn("h-full rounded-full", b.bar)} style={{ width: `${m.accuracy}%` }} />
                  </div>
                  <span className="w-10 shrink-0 text-right text-sm font-medium tabular-nums text-ink dark:text-foreground">
                    {m.accuracy}%
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-qcm-muted dark:text-muted-foreground">
                    {m.correct} <T>of </T>{m.answered} <T>answers fully correct</T>
                    <T>{m.status === "insufficient"
                      ? ` · needs ${WEAK_MODULE_MIN_ANSWERS - m.answered} more for a verdict`
                      : ""}</T>
                  </p>
                  <Link
                    href={`/dashboard/qcm/session?module=${encodeURIComponent(m.id)}`}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    <T>Practise this module</T>
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {modules.length > MODULES_PREVIEW_COUNT ? (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          aria-expanded={all}
          className="mt-4 self-start text-sm font-medium text-primary hover:underline"
        >
          {all ? <T>{"Show fewer"}</T> : `Show all ${modules.length} modules`}
        </button>
      ) : null}
    </AnalyticsCard>
  );
}
