import type { LeaderboardRow } from "@/lib/leaderboard-types";
import { cn } from "@/lib/utils";

import { Avatar, RankMark, WinChips } from "./rank-bits";

import { T } from "@/components/i18n/lang-provider";
export function RankList({ rows }: { rows: LeaderboardRow[] }) {
  if (rows.length === 0) return null;
  return (
    <section aria-label="Full ranking" className="hairline overflow-hidden rounded-card border bg-card shadow-card">
      <ol className="divide-y divide-qcm-line dark:divide-white/10">
        {rows.map((r, i) => {
          const gap = i > 0 && r.rank - rows[i - 1].rank > 1;
          return (
            <li key={r.rank}>
              {gap ? (
                <p className="bg-tint/60 py-1 text-center text-xs text-qcm-muted dark:bg-white/5 dark:text-muted-foreground" aria-hidden>
                  ⋯
                </p>
              ) : null}
              <div
                className={cn(
                  "flex items-center gap-3 px-4 py-3 sm:gap-4 sm:px-5",
                  r.isMe && "bg-tint dark:bg-primary/10"
                )}
                aria-current={r.isMe ? "true" : undefined}
              >
                <RankMark rank={r.rank} />
                <Avatar name={r.name} url={r.avatar} />
                <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                  <span
                    className={cn(
                      "truncate font-medium",
                      r.isMe ? "text-primary" : "text-ink dark:text-foreground"
                    )}
                  >
                    <T>{r.name}</T>
                  </span>
                  {r.isMe ? (
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                      <T>You</T>
                    </span>
                  ) : null}
                  <WinChips gold={r.gold} silver={r.silver} bronze={r.bronze} />
                </p>
                <p className="shrink-0 text-right">
                  <span className="font-bold tabular-nums text-primary"><T>{r.points.toLocaleString("en-GB")}</T></span>
                  <span className="ml-1 text-xs text-qcm-muted dark:text-muted-foreground"><T>pts</T></span>
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
