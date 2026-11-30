import { ordinal } from "@/lib/leaderboard-format";
import type { LeaderboardRow } from "@/lib/leaderboard-types";
import { cn } from "@/lib/utils";

import { Avatar, RankMark, WinChips } from "./rank-bits";

import { T } from "@/components/i18n/lang-provider";
const ORDER: Record<number, string> = { 1: "sm:order-2", 2: "sm:order-1", 3: "sm:order-3" };
const LIFT: Record<number, string> = { 1: "sm:pt-12", 2: "sm:pt-8", 3: "sm:pt-5" };

export function Podium({ top }: { top: LeaderboardRow[] }) {
  if (top.length === 0) return null;
  return (
    <ol
      aria-label="Top three students"
      className="grid gap-3 sm:grid-cols-3 sm:items-end"
    >
      {top.map((r) => (
        <li
          key={r.rank}
          className={cn(
            "hairline flex min-w-0 flex-col items-center rounded-card border bg-card px-4 pb-4 pt-5 text-center shadow-card",
            ORDER[r.rank],
            LIFT[r.rank],
            r.isMe && "ring-2 ring-primary/40"
          )}
        >
          <RankMark rank={r.rank} />
          <div className="mt-3">
            <Avatar name={r.name} url={r.avatar} size="lg" />
          </div>
          <p className="mt-3 max-w-full truncate font-medium text-ink dark:text-foreground">
            <T>{r.name}</T>
            {r.isMe ? <span className="ml-1.5 text-xs font-normal text-primary"><T>(you)</T></span> : null}
          </p>
          <p className="mt-0.5 text-xs text-qcm-muted dark:text-muted-foreground"><T>{ordinal(r.rank)}</T></p>
          <p className="mt-2 text-2xl font-bold leading-none text-primary">
            <T>{r.points.toLocaleString("en-GB")}</T>
            <span className="ml-1 text-xs font-medium text-qcm-muted dark:text-muted-foreground"><T>pts</T></span>
          </p>
          <div className="mt-2 min-h-[20px]">
            <WinChips gold={r.gold} silver={r.silver} bronze={r.bronze} />
          </div>
        </li>
      ))}
    </ol>
  );
}
