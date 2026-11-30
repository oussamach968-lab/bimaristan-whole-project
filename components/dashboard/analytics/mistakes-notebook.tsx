import Link from "next/link";
import { BookX } from "lucide-react";

import { formatShortDay, isoToZoneDay } from "@/lib/qcm-analytics-calc";
import type { MistakesRaw } from "@/lib/qcm-analytics-types";
import { AnalyticsCard } from "./analytics-card";

import { T } from "@/components/i18n/lang-provider";
export function MistakesNotebook({ mistakes }: { mistakes: MistakesRaw }) {
  const { total, items } = mistakes;

  return (
    <AnalyticsCard aria-labelledby="mistakes-title" className="flex flex-col">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h4 id="mistakes-title" className="text-base font-medium text-ink dark:text-foreground sm:text-lg">
          <T>Mistakes notebook</T>
        </h4>
        {total > 0 ? (
          <span className="text-xs font-medium text-qcm-danger">
            {total} <T>to review</T>
          </span>
        ) : null}
      </div>
      <p className="mt-0.5 text-xs text-qcm-muted dark:text-muted-foreground">
        <T>Questions whose latest answer was not fully correct. Answer one correctly
        later and it leaves the list on its own.</T>
      </p>

      {items.length === 0 ? (
        <div className="mt-5 flex flex-1 flex-col items-center justify-center rounded-md bg-black/[0.04] px-4 py-8 text-center dark:bg-white/[0.06]">
          <BookX className="size-6 text-qcm-muted dark:text-muted-foreground" aria-hidden />
          <p className="mt-2 text-sm text-qcm-muted dark:text-muted-foreground">
            <T>No mistakes to review. Every question you answered last time was fully correct.</T>
          </p>
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-black/10 dark:divide-white/10">
          {items.map((m) => {
            const context = [m.faculty_name, m.year_label, m.module_title, m.lesson_title]
              .filter((x): x is string => Boolean(x && x.trim()))
              .join(" · ");
            const day = m.answered_at ? isoToZoneDay(m.answered_at) : "";
            return (
              <li key={m.question_id} className="py-3 first:pt-0 last:pb-0">
                <p className="line-clamp-3 break-words text-sm font-medium text-ink dark:text-foreground">
                  {m.question_text?.trim() || <T>{"Question"}</T>}
                </p>
                <dl className="mt-1.5 space-y-0.5 text-xs">
                  <div className="flex gap-1.5">
                    <dt className="shrink-0 font-medium text-qcm-danger"><T>Your answer:</T></dt>
                    <dd className="min-w-0 break-words text-ink dark:text-foreground">
                      {m.selected.length ? m.selected.join(" · ") : <T>{"Not answered"}</T>}
                    </dd>
                  </div>
                  <div className="flex gap-1.5">
                    <dt className="shrink-0 font-medium text-qcm-teal"><T>Correct answer:</T></dt>
                    <dd className="min-w-0 break-words text-ink dark:text-foreground">
                      <T>{m.correct.length ? m.correct.join(" · ") : "—"}</T>
                    </dd>
                  </div>
                </dl>
                <p className="mt-1.5 break-words text-[11px] text-qcm-muted dark:text-muted-foreground">
                  <T>{context}</T>
                  <T>{context && day ? " · " : ""}</T>
                  <T>{day ? formatShortDay(day) : ""}</T>
                </p>
              </li>
            );
          })}
        </ul>
      )}

      {total > 0 ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          {total > items.length ? (
            <p className="text-xs text-qcm-muted dark:text-muted-foreground">
              <T>Showing the latest </T>{items.length} <T>of </T>{total}.
            </p>
          ) : (
            <span />
          )}
          <Link
            href="/dashboard/mistakes"
            className="inline-flex h-9 items-center whitespace-nowrap rounded-btn bg-primary px-4 text-sm font-medium text-white transition-opacity hover:opacity-90"
          >
            <T>Open Mistakes notebook</T>
          </Link>
        </div>
      ) : null}
    </AnalyticsCard>
  );
}
