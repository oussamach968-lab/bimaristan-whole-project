"use client";

import Link from "next/link";
import { ArrowRight, BookOpen, ChevronRight, Info } from "lucide-react";

import { cn } from "@/lib/utils";
import type { HomeGap } from "@/lib/qcm-home-loader";

import { T } from "@/components/i18n/lang-provider";
type InProgressItem = {
  id: string;
  title: string;
  when: string;
  done: number;
  total: number;
};

/** Figma nodes 74:1850 / 74:1875 — resumable session cards. */
export function InProgressSessions({ sessions = [] }: { sessions?: InProgressItem[] }) {
  return (
    <section className="font-inter">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-qcm-ink dark:text-foreground">
          <T>In Progress Sessions</T>
        </h2>
        <Link
          href="/dashboard/qcm/new"
          className="inline-flex items-center gap-1 text-base text-qcm-blue hover:underline"
        >
          <T>View all</T>
          <ChevronRight className="size-3.5" aria-hidden />
        </Link>
      </div>

      {sessions.length === 0 ? (
        <div className="mt-6 flex flex-col items-center justify-center rounded-3xl border border-dashed border-qcm-line p-10 text-center dark:border-white/15">
          <p className="text-sm font-medium text-qcm-ink dark:text-foreground">
            <T>No sessions in progress</T>
          </p>
          <p className="mt-1 text-sm text-qcm-muted dark:text-foreground/60">
            <T>Start a new session to begin practising.</T>
          </p>
          <Link
            href="/dashboard/qcm/new"
            className="mt-4 inline-flex items-center gap-2 rounded-2xl border border-qcm-blue px-5 py-2.5 text-sm font-bold text-qcm-blue transition-colors hover:bg-qcm-blue/5"
          >
            <T>New Session </T><ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      ) : (
      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        {sessions.map((s) => {
          const pct = Math.round((s.done / s.total) * 100);
          return (
            <article
              key={s.id}
              className="flex flex-col gap-6 rounded-3xl border border-qcm-line bg-card p-[25px] dark:border-white/10"
            >
              <div className="flex items-center gap-4">
                <span className="flex size-12 items-center justify-center rounded-2xl bg-tint text-qcm-blue">
                  <BookOpen className="size-6" strokeWidth={1.75} aria-hidden />
                </span>
                <div>
                  <h3 className="text-base font-bold text-qcm-ink dark:text-foreground">
                    <T>{s.title}</T>
                  </h3>
                  <p className="mt-0.5 text-[11px] text-qcm-muted dark:text-foreground/60">
                    <T>{s.when}</T>
                  </p>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-qcm-ink dark:text-foreground">
                    {s.done} / {s.total} <T>Questions</T>
                  </span>
                  <span className="text-qcm-blue">{pct}%</span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-qcm-tintbg dark:bg-white/10">
                  <div
                    className="h-full rounded-full bg-qcm-blue"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              <Link
                href="/dashboard/qcm/new"
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-qcm-blue py-[11px] text-sm font-bold text-qcm-blue transition-colors hover:bg-qcm-blue/5"
              >
                <T>Resume Session</T>
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </article>
          );
        })}
      </div>
      )}
    </section>
  );
}

const toneColor = {
  danger: "text-qcm-danger",
  warn: "text-qcm-warn",
  ok: "text-qcm-blue",
} as const;

const toneBar = {
  danger: "bg-qcm-danger",
  warn: "bg-qcm-warn",
  ok: "bg-qcm-blue",
} as const;

/** Figma node 75:2150 — "Knowledge Gaps" minimalist list. */
export function KnowledgeGaps({ gaps }: { gaps: HomeGap[] }) {
  return (
    <section className="flex h-full flex-col rounded-xl border border-qcm-line bg-card p-[25px] font-inter shadow-[0px_10px_15px_-3px_rgba(0,0,0,0.05)] dark:border-white/10">
      <div className="flex items-center justify-between pb-6">
        <h2 className="text-xl font-semibold text-qcm-ink dark:text-foreground">
          <T>Knowledge Gaps</T>
        </h2>
        <Info className="size-5 text-qcm-muted dark:text-muted-foreground" strokeWidth={1.75} aria-hidden />
      </div>

      {gaps.length === 0 ? (
        <p className="text-sm text-qcm-muted dark:text-foreground/60">
          <T>No weak spots yet — your gaps will appear here once you've practised a few topics.</T>
        </p>
      ) : (
      <div className="flex flex-col gap-4">
        {gaps.map((g) => (
          <div key={g.id} className="rounded-lg bg-qcm-softbg p-4 dark:bg-white/5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold tracking-tight text-qcm-ink dark:text-foreground">
                <T>{g.topic}</T>
              </span>
              <span className={cn("text-sm font-bold", toneColor[g.tone])}>
                {g.score}%
              </span>
            </div>
            <div className="mt-2 flex gap-1">
              {Array.from({ length: 3 }).map((_, i) => (
                <span
                  key={i}
                  className={cn(
                    "h-1.5 flex-1 rounded-full",
                    i < g.filled ? toneBar[g.tone] : "bg-qcm-line"
                  )}
                />
              ))}
            </div>
            <button
              type="button"
              className="mt-2 text-xs text-qcm-muted hover:text-qcm-blue dark:text-foreground/60"
            >
              <T>Retake the questions →</T>
            </button>
          </div>
        ))}
      </div>
      )}

      <button
        type="button"
        className="mt-6 py-2 text-center text-sm font-medium tracking-tight text-qcm-muted hover:text-qcm-blue dark:text-foreground/60"
      >
        <T>View All Weak Points</T>
      </button>
    </section>
  );
}
