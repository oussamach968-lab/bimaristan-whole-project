"use client";

import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  BookOpenCheck,
  Check,
  Clock,
  Eye,
  FileQuestion,
  Layers,
  SlidersHorizontal,
  Zap,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { EASE } from "@/components/shared/motion";
import { assets } from "@/lib/assets";
import {
  estimateMinutes,
  formatDuration,
  type Lesson,
  type QuestionOrder,
  type SessionMode,
} from "@/lib/qcm-data";

import { T } from "@/components/i18n/lang-provider";
/**
 * Figma frame 75:2682 — "NewSession - Step 3" Final Review.
 * Left: context + vertical status stepper + illustration.
 * Right: glassmorphism summary bento (specialties, mode, volume, actions).
 */
export function FinalReview({
  lessons,
  order,
  mode,
  onBack,
  onEdit,
  onLaunch,
}: {
  lessons: Lesson[];
  order: QuestionOrder;
  mode: SessionMode;
  onBack: () => void;
  onEdit: () => void;
  onLaunch: () => void;
}) {
  const reduce = useReducedMotion();
  const total = lessons.reduce((sum, l) => sum + l.questions, 0);

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: EASE }}
      className="grid gap-6 font-inter lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]"
    >
      {/* Left column */}
      <div className="flex flex-col gap-5">
        <button
          type="button"
          onClick={onBack}
          className="flex w-fit items-center gap-1.5 text-sm font-medium text-qcm-blue hover:underline"
        >
          <ArrowLeft className="size-3" aria-hidden />
          <T>Back to Settings</T>
        </button>

        <h1 className="text-[40px] font-bold leading-tight tracking-tight text-qcm-ink dark:text-foreground sm:text-5xl">
          <T>Final </T><span className="text-qcm-blue"><T>Review</T></span>
        </h1>
        <p className="max-w-[384px] text-lg text-qcm-muted dark:text-foreground/70">
          <T>Almost there, Doctor. Please verify your session parameters before you
          start</T>
        </p>

        {/* Vertical status stepper */}
        <div className="flex flex-col gap-4 py-2">
          {[
            { label: "Selection", done: true },
            { label: "Configuration", done: true },
            { label: "Final Review", done: false },
          ].map((s) => (
            <div key={s.label} className="flex items-center gap-4">
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-full text-white",
                  s.done ? "bg-[#316BF3]" : "bg-qcm-blue"
                )}
              >
                {s.done ? (
                  <Check className="size-4" strokeWidth={3} aria-hidden />
                ) : (
                  <Eye className="size-4" strokeWidth={2.25} aria-hidden />
                )}
              </span>
              <span
                className={cn(
                  "text-sm font-semibold",
                  s.done
                    ? "text-qcm-ink/60 dark:text-foreground/50"
                    : "text-qcm-blue"
                )}
              >
                <T>{s.label}</T>
              </span>
            </div>
          ))}
        </div>

        {/* Illustration */}
        <div className="relative h-[200px] overflow-hidden rounded-xl border border-qcm-line dark:border-white/10 sm:h-[274px]">
          <Image
            src={assets.sessionIllustration}
            alt=""
            fill
            sizes="(max-width: 1024px) 100vw, 384px"
            className="object-cover opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#f8f9ff] to-transparent dark:from-background" />
        </div>
      </div>

      {/* Right column — summary bento */}
      <div className="rounded-xl border border-[#e2e8f0]/80 bg-white/80 p-6 shadow-[0px_10px_15px_-3px_rgba(0,0,0,0.05)] backdrop-blur-md sm:p-8 dark:border-white/10 dark:bg-white/5">
        <div className="flex flex-col gap-8">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <span className="flex size-9 items-center justify-center rounded-lg bg-qcm-blue/10 text-qcm-blue">
                <BookOpenCheck className="size-5" strokeWidth={1.75} aria-hidden />
              </span>
              <h2 className="text-2xl font-semibold text-qcm-ink dark:text-foreground">
                <T>Session Summary</T>
              </h2>
            </div>
            <span className="rounded-full bg-qcm-teal/10 px-4 py-1 text-xs font-semibold uppercase tracking-wider text-qcm-teal">
              <T>Ready to start</T>
            </span>
          </div>

          {/* Bento grid */}
          <div className="grid gap-6 sm:grid-cols-2">
            {/* Selected specialties */}
            <div className="flex flex-col justify-between rounded-xl border border-qcm-line/30 bg-qcm-tintbg p-[17px] dark:bg-white/5">
              <div className="flex items-center gap-2 pb-4">
                <Layers className="size-4 text-qcm-muted dark:text-muted-foreground" strokeWidth={2} aria-hidden />
                <span className="text-sm font-medium text-qcm-muted dark:text-foreground/70">
                  <T>Modules / Lessons picked</T>
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {lessons.length ? (
                  lessons.slice(0, 4).map((l) => (
                    <span
                      key={l.id}
                      className="rounded bg-[#D3E4FE] px-2 py-1 text-sm font-medium text-qcm-ink dark:bg-qcm-blue/20 dark:text-foreground"
                    >
                      <T>{l.name}</T>
                    </span>
                  ))
                ) : (
                  <span className="text-sm text-qcm-muted dark:text-muted-foreground"><T>No lessons picked</T></span>
                )}
                {lessons.length > 4 && (
                  <span className="rounded bg-[#D3E4FE] px-2 py-1 text-sm font-medium text-qcm-ink dark:bg-qcm-blue/20 dark:text-foreground">
                    +{lessons.length - 4}
                  </span>
                )}
              </div>
              <div className="flex justify-end pt-4">
                <button
                  type="button"
                  onClick={onEdit}
                  className="text-xs font-semibold text-qcm-blue hover:underline"
                >
                  <T>Edit List</T>
                </button>
              </div>
            </div>

            {/* Mode & difficulty */}
            <div className="flex flex-col gap-4 rounded-xl border border-qcm-line/30 bg-qcm-tintbg p-[17px] dark:bg-white/5">
              <div className="flex items-center gap-2">
                <SlidersHorizontal
                  className="size-4 text-qcm-muted dark:text-muted-foreground"
                  strokeWidth={2}
                  aria-hidden
                />
                <span className="text-sm font-medium text-qcm-muted dark:text-foreground/70">
                  <T>Difficulty &amp; Mode</T>
                </span>
              </div>
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <span className="text-base text-qcm-muted dark:text-foreground/70">
                    <T>Order</T>
                  </span>
                  <span className="text-xl font-semibold capitalize text-qcm-blue">
                    <T>{order}</T>
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-base text-qcm-muted dark:text-foreground/70">
                    <T>Mode</T>
                  </span>
                  <span className="rounded bg-black px-2 py-1 text-xs font-semibold uppercase text-white dark:bg-white dark:text-ink">
                    <T>{mode}</T> <T>Mode</T>
                  </span>
                </div>
              </div>
            </div>

            {/* Total volume (large stat) */}
            <div className="flex items-center justify-between rounded-xl bg-[#316BF3] p-6 sm:col-span-2">
              <div className="flex items-center gap-6">
                <span className="flex size-[58px] items-center justify-center rounded-full bg-white/15 text-navy">
                  <FileQuestion className="size-7" strokeWidth={1.75} aria-hidden />
                </span>
                <div>
                  <p className="text-sm font-medium uppercase tracking-widest text-navy/80">
                    <T>Total Volume</T>
                  </p>
                  <p className="flex items-baseline gap-2 text-navy">
                    <span className="text-5xl font-bold tracking-tight">
                      {total}
                    </span>
                    <span className="text-2xl font-semibold opacity-70">
                      <T>Questions</T>
                    </span>
                  </p>
                </div>
              </div>
              <div className="text-right text-navy">
                <p className="flex items-center justify-end gap-1.5 text-sm">
                  <Clock className="size-3.5" aria-hidden />
                  <T>Estimated time:</T>
                </p>
                <p className="text-xl font-semibold">
                  <T>{formatDuration(estimateMinutes(total))}</T>
                </p>
              </div>
            </div>
          </div>

          {/* Footer actions */}
          <div className="flex flex-col gap-4 border-t border-qcm-line pt-8 sm:flex-row sm:items-center dark:border-white/15">
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-qcm-line px-8 py-4 text-sm font-medium text-qcm-muted transition-colors hover:bg-qcm-tintbg dark:border-white/10 dark:text-foreground dark:hover:bg-white/5"
            >
              <SlidersHorizontal className="size-4" aria-hidden />
              <T>Change Parameters</T>
            </button>
            <button
              type="button"
              onClick={onLaunch}
              className="inline-flex h-16 flex-1 items-center justify-center gap-3 rounded-lg bg-black text-2xl font-semibold text-white shadow-[0px_20px_25px_-5px_rgba(0,81,213,0.15)] transition-colors hover:bg-black/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-qcm-blue focus-visible:ring-offset-2 dark:bg-white dark:text-ink dark:hover:bg-white/90"
            >
              <T>Launch Session</T>
              <Zap className="size-5 fill-current" strokeWidth={0} aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
