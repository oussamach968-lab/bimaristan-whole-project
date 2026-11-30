import { CalendarDays, Users } from "lucide-react";

import { lastDayLabel } from "@/lib/leaderboard-format";
import type { LeaderboardLive } from "@/lib/leaderboard-types";

import { T } from "@/components/i18n/lang-provider";
type Ok = Extract<LeaderboardLive, { status: "ok" }>;

export function MyRankCard({ data }: { data: Ok }) {
  const { me, total } = data;
  const ranked = me.rank != null;
  return (
    <section
      aria-label="Your ranking"
      className="hairline rounded-card border bg-card p-5 shadow-card sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-qcm-muted dark:text-muted-foreground">
              <T>Your rank</T>
            </p>
            <p className="mt-1 flex items-baseline gap-1.5">
              <span className="text-[32px] font-bold leading-none text-ink dark:text-foreground">
                <T>{ranked ? `#${me.rank}` : "—"}</T>
              </span>
              {ranked ? (
                <span className="text-sm text-qcm-muted dark:text-muted-foreground"><T>of </T>{total}</span>
              ) : null}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-qcm-muted dark:text-muted-foreground">
              <T>Your points</T>
            </p>
            <p className="mt-1 text-[32px] font-bold leading-none text-primary">
              <T>{me.points.toLocaleString("en-GB")}</T>
            </p>
          </div>
        </div>

        <div className="min-w-0 space-y-1.5 text-sm text-qcm-muted dark:text-muted-foreground">
          <p className="flex items-center gap-2">
            <Users className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0 break-words"><T>{data.groupLabel}</T></span>
          </p>
          <p className="flex items-center gap-2">
            <CalendarDays className="size-4 shrink-0" aria-hidden />
            <span>
              <T>{data.periodLabel}</T> <T>· ends </T><T>{lastDayLabel(data.periodEnd)}</T>
            </span>
          </p>
        </div>
      </div>

      {!ranked ? (
        <p className="mt-4 rounded-btn bg-tint px-3 py-2 text-sm text-ink dark:bg-white/5 dark:text-foreground">
          <T>You&apos;re not on the board yet. Answer questions from your own year fully correct to earn
          your first point.</T>
        </p>
      ) : null}
    </section>
  );
}
