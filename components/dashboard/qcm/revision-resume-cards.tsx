"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Brain, PlayCircle, Trash2 } from "lucide-react";

import { T } from "@/components/i18n/lang-provider";
/** "Mon 2 Nov, 22:18" in Algeria time (UTC+1, no summer time). Written by hand so the
 *  server and the phone always print exactly the same text. */
function algiersShort(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 3_600_000);
  const W = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${W[d.getUTCDay()]} ${d.getUTCDate()} ${M[d.getUTCMonth()]}, ${hh}:${mm}`;
}

function ago(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  const d = Math.round(s / 86400);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

/** "Continue your session": the unfinished MCQ session saved while answering. */
export function ResumeSessionCard({ title, answered, total, updatedAt }: { title: string; answered: number; total: number; updatedAt: string }) {
  const router = useRouter();
  const [gone, setGone] = useState(false);
  // "saved 5 min ago" depends on the clock, so it is only written in the browser.
  const [when, setWhen] = useState("");
  useEffect(() => setWhen(ago(updatedAt)), [updatedAt]);
  const [pending, start] = useTransition();
  if (gone) return null;
  const pct = total ? Math.round((100 * answered) / total) : 0;
  return (
    <div className="hairline mt-7 rounded-card border bg-card p-5 shadow-card sm:p-6" data-testid="resume-card">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-tint text-primary">
            <PlayCircle className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-base font-medium text-ink dark:text-foreground sm:text-lg"><T>Continue your session: </T><T>{title}</T></h3>
            <p className="text-sm text-qcm-muted dark:text-muted-foreground" data-testid="resume-progress">
              {answered} <T>of </T>{total} <T>answered</T><T>{when ? ` · saved ${when}` : ""}</T>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={pending}
            data-testid="resume-discard"
            onClick={() => {
              if (!window.confirm("Discard this unfinished session? Your answers in it will be lost.")) return;
              start(async () => {
                await fetch("/api/qcm/draft", { method: "DELETE" }).catch(() => {});
                setGone(true);
                router.refresh();
              });
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-btn border border-qcm-line px-3 text-sm font-medium text-foreground hover:bg-black/[0.03] dark:border-white/15"
          >
            <Trash2 className="size-4" aria-hidden /> <T>Discard</T>
          </button>
          <Link
            href="/dashboard/qcm/session?resume=1"
            data-testid="resume-btn"
            className="inline-flex h-10 items-center justify-center whitespace-nowrap rounded-btn bg-primary px-4 text-sm font-medium text-white transition-opacity hover:opacity-90"
          >
            <T>Resume</T>
          </Link>
        </div>
      </div>
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[#d3e4fe]/40 dark:bg-white/10" aria-hidden>
        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Smart revision: questions you got wrong come back after 1, 3, 7 and 21 days. */
export function SmartRevisionCard({ due, queue, mastered, nextDue }: { due: number; queue: number; mastered: number; nextDue: string | null }) {
  if (queue === 0 && mastered === 0) return null;
  const next = nextDue ? algiersShort(nextDue) : null;
  return (
    <div className="hairline mt-7 flex flex-wrap items-center justify-between gap-4 rounded-card border bg-card p-5 shadow-card sm:p-6" data-testid="smart-revision">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
          <Brain className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h3 className="text-base font-medium text-ink dark:text-foreground sm:text-lg" data-testid="revision-due">
            {due > 0 ? `${due} MCQ${due === 1 ? "" : "s"} to revise today` : <T>{"Smart revision: nothing due today"}</T>}
          </h3>
          <p className="text-sm text-qcm-muted dark:text-muted-foreground" data-testid="revision-stats">
            {queue} <T>in revision · </T>{mastered} <T>mastered</T>
            <T>{due === 0 && next ? ` · next on ${next}` : ""}</T>
          </p>
          <p className="mt-0.5 text-xs text-qcm-muted dark:text-muted-foreground">
            <T>Questions you miss come back after 1, 3, 7 and 21 days until you get them right 4 times.</T>
          </p>
        </div>
      </div>
      {due > 0 && (
        <Link
          href="/dashboard/qcm/session?revision=1&mode=basic"
          data-testid="revision-start"
          className="inline-flex h-10 items-center justify-center whitespace-nowrap rounded-btn bg-primary px-4 text-sm font-medium text-white transition-opacity hover:opacity-90"
        >
          <T>Start revision</T>
        </Link>
      )}
    </div>
  );
}
