import { CalendarDays, CheckCircle2, Flame, Target, type LucideIcon } from "lucide-react";

import { formatShortDay, pct } from "@/lib/qcm-analytics-calc";
import type { AnalyticsOverviewRaw } from "@/lib/qcm-analytics-types";

import { T } from "@/components/i18n/lang-provider";
function Card({
  icon: Icon,
  label,
  value,
  unit,
  lines,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  unit?: string;
  lines: string[];
}) {
  return (
    <div className="hairline flex min-w-0 flex-col rounded-card border bg-card p-5 shadow-card">
      <div className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[5px] bg-tint">
          <Icon className="size-5 text-primary" strokeWidth={1.75} aria-hidden />
        </span>
        <p className="text-[15px] text-ink dark:text-foreground"><T>{label}</T></p>
      </div>
      <p className="mt-4 flex items-baseline gap-2">
        <span className="text-[32px] font-bold leading-none text-ink dark:text-foreground">
          <T>{value}</T>
        </span>
        {unit ? (
          <span className="text-sm text-qcm-muted dark:text-muted-foreground"><T>{unit}</T></span>
        ) : null}
      </p>
      <div className="mt-3 space-y-0.5">
        {lines.map((l) => (
          <p key={l} className="text-xs text-qcm-muted dark:text-muted-foreground">
            <T>{l}</T>
          </p>
        ))}
      </div>
    </div>
  );
}

const fmt = (n: number) => n.toLocaleString("en-US");

export function OverviewCards({ o }: { o: AnalyticsOverviewRaw }) {
  const accuracy = pct(o.correct, o.answered);

  const solvedLines = [`${fmt(o.distinct_questions)} different questions`];
  if (o.skipped > 0) {
    solvedLines.push(`${fmt(o.skipped)} skipped (not counted)`);
  }

  let weekLine: string;
  if (o.last7 === 0 && o.prev7 === 0) weekLine = "No activity in the last 14 days";
  else if (o.prev7 === 0) weekLine = "Nothing the 7 days before";
  else if (o.last7 === o.prev7) weekLine = `Same as the 7 days before (${fmt(o.prev7)})`;
  else {
    const change = Math.round(((o.last7 - o.prev7) / o.prev7) * 100);
    weekLine = `${change > 0 ? "Up" : "Down"} ${Math.abs(change)}% from the 7 days before (${fmt(o.prev7)})`;
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Card
        icon={CheckCircle2}
        label="Questions solved"
        value={fmt(o.answered)}
        unit="answers"
        lines={solvedLines}
      />
      <Card
        icon={Target}
        label="Overall accuracy"
        value={accuracy === null ? "—" : `${accuracy}%`}
        lines={[
          `${fmt(o.correct)} of ${fmt(o.answered)} fully correct`,
          "Partly right counts as not correct",
        ]}
      />
      <Card
        icon={CalendarDays}
        label="Active study days"
        value={fmt(o.active_days)}
        unit={o.active_days === 1 ? "day" : "days"}
        lines={[o.first_day ? `Since ${formatShortDay(o.first_day)} ${o.first_day.slice(0, 4)}` : "No study days yet"]}
      />
      <Card
        icon={Flame}
        label="Last 7 days"
        value={fmt(o.last7)}
        unit="answers"
        lines={[weekLine]}
      />
    </div>
  );
}
