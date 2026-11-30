import Link from "next/link";

import type { LeaderboardPeriod, LeaderboardScope } from "@/lib/leaderboard-types";
import { cn } from "@/lib/utils";

import { T } from "@/components/i18n/lang-provider";
type View = "rankings" | "history";

function href(v: View, period: LeaderboardPeriod, scope: LeaderboardScope) {
  const q = new URLSearchParams();
  if (v === "history") q.set("view", "history");
  if (period !== "month") q.set("period", period);
  if (scope !== "university") q.set("scope", scope);
  const s = q.toString();
  return `/dashboard/leaderboard${s ? `?${s}` : ""}`;
}

function Segment<T extends string>({
  label,
  items,
  value,
  to,
}: {
  label: string;
  items: { value: T; text: string }[];
  value: T;
  to: (v: T) => string;
}) {
  return (
    <nav aria-label={label} className="inline-flex rounded-btn bg-tint p-1 dark:bg-white/5">
      {items.map((it) => {
        const active = it.value === value;
        return (
          <Link
            key={it.value}
            href={to(it.value)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "whitespace-nowrap rounded-[6px] px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              active
                ? "bg-card text-primary shadow-sm dark:bg-white/10 dark:text-[#7aa7ff]"
                : "text-qcm-muted hover:text-ink dark:text-muted-foreground dark:hover:text-foreground"
            )}
          >
            <T>{it.text}</T>
          </Link>
        );
      })}
    </nav>
  );
}

export function LeaderboardFilters({
  view,
  period,
  scope,
  showScope,
}: {
  view: View;
  period: LeaderboardPeriod;
  scope: LeaderboardScope;
  showScope: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Segment<View>
        label="Leaderboard view"
        value={view}
        items={[
          { value: "rankings", text: "Rankings" },
          { value: "history", text: "Past winners" },
        ]}
        to={(v) => href(v, period, scope)}
      />
      {view === "rankings" ? (
        <>
          <Segment<LeaderboardPeriod>
            label="Ranking period"
            value={period}
            items={[
              { value: "month", text: "This month" },
              { value: "year", text: "Academic year" },
            ]}
            to={(p) => href("rankings", p, scope)}
          />
          {showScope ? (
            <Segment<LeaderboardScope>
              label="Ranking group"
              value={scope}
              items={[
                { value: "university", text: "My university" },
                { value: "discipline", text: "All universities" },
              ]}
              to={(s) => href("rankings", period, s)}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}
