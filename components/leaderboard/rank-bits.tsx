import { Medal, Trophy } from "lucide-react";

import { ordinal } from "@/lib/leaderboard-format";
import { cn } from "@/lib/utils";

import { T } from "@/components/i18n/lang-provider";
const TONE: Record<number, string> = {
  1: "bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300",
  2: "bg-slate-100 text-slate-600 dark:bg-slate-400/15 dark:text-slate-300",
  3: "bg-orange-100 text-orange-700 dark:bg-orange-400/15 dark:text-orange-300",
};

/** Medal for ranks 1-3, plain number otherwise. The number is always present (not colour-only). */
export function RankMark({ rank, className }: { rank: number; className?: string }) {
  if (rank >= 1 && rank <= 3) {
    const Icon = rank === 1 ? Trophy : Medal;
    return (
      <span
        className={cn(
          "inline-flex size-9 shrink-0 items-center justify-center rounded-full",
          TONE[rank],
          className
        )}
        role="img"
        aria-label={ordinal(rank)}
      >
        <Icon className="size-[18px]" aria-hidden />
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center text-sm font-semibold tabular-nums text-qcm-muted dark:text-muted-foreground",
        className
      )}
      aria-label={`Rank ${rank}`}
    >
      {rank}
    </span>
  );
}

export function Avatar({
  name,
  url,
  size = "md",
}: {
  name: string;
  url: string | null;
  size?: "md" | "lg";
}) {
  const box = size === "lg" ? "size-14 text-lg" : "size-9 text-sm";
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" loading="lazy" className={cn(box, "shrink-0 rounded-full object-cover")} />;
  }
  return (
    <span
      aria-hidden
      className={cn(
        box,
        "flex shrink-0 items-center justify-center rounded-full bg-tint font-semibold text-primary"
      )}
    >
      <T>{name.charAt(0).toUpperCase()}</T>
    </span>
  );
}

/** Past wins (finalized periods only), shown next to a name. */
export function WinChips({ gold, silver, bronze }: { gold: number; silver: number; bronze: number }) {
  if (!gold && !silver && !bronze) return null;
  const parts: { n: number; label: string; tone: string }[] = [
    { n: gold, label: "first place", tone: TONE[1] },
    { n: silver, label: "second place", tone: TONE[2] },
    { n: bronze, label: "third place", tone: TONE[3] },
  ];
  return (
    <span className="inline-flex items-center gap-1">
      {parts
        .filter((p) => p.n > 0)
        .map((p) => (
          <span
            key={p.label}
            title={`${p.n} × ${p.label} in finished periods`}
            aria-label={`${p.n} times ${p.label} in finished periods`}
            className={cn(
              "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none",
              p.tone
            )}
          >
            <Medal className="size-3" aria-hidden />
            {p.n}
          </span>
        ))}
    </span>
  );
}
