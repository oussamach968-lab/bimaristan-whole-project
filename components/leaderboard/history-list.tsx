import { shortDate } from "@/lib/leaderboard-format";
import type { HistoryEntry } from "@/lib/leaderboard-types";

import { RankMark } from "./rank-bits";

import { T } from "@/components/i18n/lang-provider";
export function HistoryList({ entries, showGroup = true }: { entries: HistoryEntry[]; showGroup?: boolean }) {
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {entries.map((e) => (
        <li key={e.id} className="hairline min-w-0 rounded-card border bg-card p-5 shadow-card">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3 className="text-base font-medium text-ink dark:text-foreground">
              <T>{e.periodLabel}</T>
              <span className="ml-2 rounded-full bg-tint px-2 py-0.5 align-middle text-[11px] font-semibold text-primary dark:bg-white/10">
                {e.kind === "year" ? <T>{"Academic year"}</T> : <T>{"Month"}</T>}
              </span>
            </h3>
            <p className="text-xs text-qcm-muted dark:text-muted-foreground">
              <T>Finalized </T><T>{shortDate(e.finalizedAt)}</T>
            </p>
          </div>
          {showGroup ? (
            <p className="mt-1 text-sm text-qcm-muted dark:text-muted-foreground">
              <T>{e.groupLabel}</T> · {e.participants} {e.participants === 1 ? <T>{"student"}</T> : <T>{"students"}</T>}
            </p>
          ) : null}
          <ol className="mt-3 space-y-2">
            {e.top.map((t) => (
              <li key={t.rank} className="flex items-center gap-3">
                <RankMark rank={t.rank} className="size-8" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink dark:text-foreground">
                  <T>{t.name}</T>
                </span>
                <span className="text-sm tabular-nums text-qcm-muted dark:text-muted-foreground">
                  <T>{t.points.toLocaleString("en-GB")}</T> <T>pts</T>
                </span>
              </li>
            ))}
          </ol>
        </li>
      ))}
    </ul>
  );
}
