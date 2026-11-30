"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  BarChart3,
  Flame,
  LineChart,
  Rocket,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { EASE } from "@/components/shared/motion";
import type { QcmHome } from "@/lib/qcm-home-loader";

import { T } from "@/components/i18n/lang-provider";
function Card({
  children,
  className,
  index,
}: {
  children: React.ReactNode;
  className?: string;
  index: number;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: EASE, delay: index * 0.07 }}
      className={cn(
        "min-h-[173px] rounded-card border p-[18px] font-inter",
        className
      )}
    >
      {children}
    </motion.div>
  );
}

function IconChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex size-[33px] items-center justify-center rounded-[5px] bg-tint text-primary">
      {children}
    </span>
  );
}

/** Figma nodes 73:14 / 74:34 / 74:40 / 73:17 — the four-card metrics row. */
export function QcmStatCards({ stats }: { stats: QcmHome }) {
  const { accuracy, percentile, streak } = stats;
  const grades = ["A", "B", "C", "D", "E"];

  return (
    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-[repeat(3,minmax(0,218fr))_298fr]">
      {/* Overall Accuracy */}
      <Card index={0} className="hairline bg-card">
        <div className="flex items-start justify-between">
          <p className="text-[13px] font-medium text-ink dark:text-foreground">
            <T>Overall Accuracy</T>
          </p>
          <IconChip>
            <LineChart className="size-5" strokeWidth={1.75} aria-hidden />
          </IconChip>
        </div>
        <p className="mt-3 text-[40px] font-bold leading-none tracking-tight text-qcm-ink dark:text-foreground">
          <T>{accuracy.value}</T>
        </p>
        <div className="mt-4 flex items-center justify-between">
          <span className="rounded-full bg-qcm-teal/20 px-2 py-0.5 text-[11px] font-bold text-qcm-teal">
            {accuracy.answered} <T>answered</T>
          </span>
          <span className="text-[11px] font-medium text-qcm-muted dark:text-foreground/60">
            <T>Target: 75%</T>
          </span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-qcm-tintbg dark:bg-white/10">
          <div
            className="h-full rounded-full bg-qcm-blue"
            style={{ width: `${accuracy.progress}%` }}
          />
        </div>
      </Card>

      {/* Percentile Rank */}
      <Card index={1} className="hairline bg-card">
        <div className="flex items-start justify-between">
          <p className="text-[13px] font-medium text-ink dark:text-foreground">
            <T>Percentile Rank</T>
          </p>
          <IconChip>
            <BarChart3 className="size-5" strokeWidth={1.75} aria-hidden />
          </IconChip>
        </div>
        <p className="mt-3 text-2xl font-bold text-ink dark:text-foreground">
          <T>{percentile.rank}</T>
        </p>
        <div className="mt-4 flex -space-x-1">
          {grades.map((g) => (
            <span
              key={g}
              className="flex size-[11px] items-center justify-center rounded-full border border-white bg-tint text-[8px] font-medium text-ink dark:text-foreground"
            >
              <T>{g}</T>
            </span>
          ))}
        </div>
        <p className="mt-2 text-[10px] text-ink dark:text-foreground/70">
          <T>{percentile.caption}</T>
        </p>
      </Card>

      {/* Daily Streak */}
      <Card index={2} className="hairline bg-card">
        <div className="flex items-start justify-between">
          <p className="text-[13px] font-medium text-ink dark:text-foreground">
            <T>Daily Streak</T>
          </p>
          <IconChip>
            <Flame className="size-5" strokeWidth={1.75} aria-hidden />
          </IconChip>
        </div>
        <p className="mt-3 text-[32px] font-bold leading-none text-qcm-ink dark:text-foreground">
          <T>{streak.days}</T>
        </p>
        <div className="mt-4 flex justify-center gap-1.5">
          {streak.week.map((d, i) => (
            <span
              key={i}
              className={cn(
                "flex h-8 w-[30px] items-center justify-center rounded-lg text-[10px] font-bold",
                d.state === "active" && "bg-qcm-blue text-white",
                d.state === "done" && "bg-qcm-blue/10 text-qcm-blue",
                d.state === "todo" && "bg-tint text-qcm-muted dark:text-muted-foreground"
              )}
            >
              <T>{d.label}</T>
            </span>
          ))}
        </div>
      </Card>

      {/* New Session CTA */}
      <Link
        href="/dashboard/qcm/new"
        className="group relative flex min-h-[173px] flex-col justify-between overflow-hidden rounded-card bg-qcm-cta p-[18px] font-inter text-white transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-qcm-blue focus-visible:ring-offset-2"
      >
        <Rocket
          className="absolute -bottom-3 -right-2 size-24 rotate-12 text-white/15"
          strokeWidth={1.25}
          aria-hidden
        />
        <p className="relative max-w-[180px] text-[13px] font-medium">
          <T>Ready for todays dose of questions ?</T>
        </p>
        <span className="relative inline-flex w-fit items-center gap-1.5 rounded-full bg-white/20 px-4 py-2 text-sm font-bold backdrop-blur-sm">
          <T>New Session</T>
          <ArrowRight className="size-3.5" aria-hidden />
        </span>
      </Link>
    </div>
  );
}
