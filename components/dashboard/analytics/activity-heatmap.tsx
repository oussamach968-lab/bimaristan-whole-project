"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Grid3x3, Table2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { HEATMAP_LEVEL_MAX } from "@/lib/qcm-analytics-config";
import { formatDayLabel, type HeatCell, type HeatmapModel } from "@/lib/qcm-analytics-calc";
import { AnalyticsCard } from "./analytics-card";

import { T, useT } from "@/components/i18n/lang-provider";
const LEVEL_CLASS = [
  "bg-black/[0.07] dark:bg-white/[0.09]",
  "bg-primary/25",
  "bg-primary/50",
  "bg-primary/75",
  "bg-primary",
] as const;

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const WEEKDAY_LABEL = ["Mon", "", "Wed", "", "Fri", "", ""];

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function describe(c: HeatCell): string {
  const day = formatDayLabel(c.date);
  if (c.answered === 0) return `${day}: no questions answered`;
  return `${day}: ${plural(c.answered, "question", "questions")} answered, ${c.correct} fully correct`;
}

function legendRanges(): string[] {
  const [a, b, c] = HEATMAP_LEVEL_MAX;
  return ["0", `1–${a}`, `${a + 1}–${b}`, `${b + 1}–${c}`, `${c + 1}+`];
}

export function ActivityHeatmap({ model }: { model: HeatmapModel }) {
  const tUi = useT();
  const [view, setView] = useState<"grid" | "table">("grid");
  const [active, setActive] = useState<{ r: number; c: number } | null>(null);
  const [focusPos, setFocusPos] = useState<{ r: number; c: number }>(() => {
    // Roving tabindex starts on the most recent day.
    const last = model.weeks.length - 1;
    for (let r = 6; r >= 0; r--) if (model.weeks[last]?.[r]) return { r, c: last };
    return { r: 0, c: last };
  });
  const scroller = useRef<HTMLDivElement>(null);
  const cellRefs = useRef(new Map<string, HTMLDivElement>());

  // Show the newest weeks first on narrow screens.
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [view]);

  const rows = useMemo(
    () =>
      Array.from({ length: 7 }, (_, r) => model.weeks.map((w) => w[r] ?? null)),
    [model]
  );

  const shown = active ? rows[active.r]?.[active.c] ?? null : null;
  const readout = shown
    ? describe(shown)
    : model.totalAnswered === 0
      ? "No answers in the last 12 months yet. Every day you study will appear here."
      : "Hover, tap or use the arrow keys on a square to see that day.";

  function move(r: number, c: number, dr: number, dc: number) {
    const nr = r + dr;
    const nc = c + dc;
    // Empty padding squares only exist in the first and last week, so one step is enough.
    if (nr < 0 || nr > 6 || nc < 0 || nc >= model.weeks.length || !rows[nr][nc]) return;
    setFocusPos({ r: nr, c: nc });
    setActive({ r: nr, c: nc });
    cellRefs.current.get(`${nr}-${nc}`)?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent, r: number, c: number) {
    const map: Record<string, [number, number]> = {
      ArrowRight: [0, 1],
      ArrowLeft: [0, -1],
      ArrowDown: [1, 0],
      ArrowUp: [-1, 0],
    };
    if (map[e.key]) {
      e.preventDefault();
      move(r, c, map[e.key][0], map[e.key][1]);
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      const cols = e.key === "Home" ? [...rows[r].keys()] : [...rows[r].keys()].reverse();
      const target = cols.find((i) => rows[r][i]);
      if (target !== undefined) {
        setFocusPos({ r, c: target });
        setActive({ r, c: target });
        cellRefs.current.get(`${r}-${target}`)?.focus();
      }
    }
  }

  return (
    <AnalyticsCard aria-labelledby="heatmap-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h4
            id="heatmap-title"
            className="text-base font-medium text-ink dark:text-foreground sm:text-lg"
          >
            <T>Study activity — last 12 months</T>
          </h4>
          <p className="mt-0.5 text-xs text-qcm-muted dark:text-muted-foreground">
            <T>{plural(model.totalAnswered, "answer", "answers")}</T> <T>on</T>{" "}
            <T>{plural(model.activeDays, "day", "days")}</T><T>. Only submitted answers count.</T>
          </p>
        </div>
        <div className="inline-flex rounded-btn border border-black/15 p-0.5 dark:border-white/15" role="group" aria-label={tUi("Heatmap view")}>
          {(
            [
              ["grid", "Calendar", Grid3x3],
              ["table", "Monthly table", Table2],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              aria-pressed={view === key}
              onClick={() => setView(key)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-[5px] px-2.5 text-xs font-medium transition-colors",
                view === key
                  ? "bg-primary text-white"
                  : "text-ink hover:bg-black/5 dark:text-foreground dark:hover:bg-white/10"
              )}
            >
              <Icon className="size-3.5" aria-hidden />
              <T>{label}</T>
            </button>
          ))}
        </div>
      </div>

      {view === "grid" ? (
        <>
          <div ref={scroller} className="mt-4 overflow-x-auto pb-2">
            <div className="inline-flex min-w-max gap-2">
              {/* weekday labels */}
              <div className="grid grid-rows-[16px_repeat(7,12px)] gap-[3px] pt-0 text-[10px] leading-[12px] text-qcm-muted dark:text-muted-foreground" aria-hidden>
                <span />
                {WEEKDAY_LABEL.map((l, i) => (
                  <span key={i} className="w-7"><T>{l}</T></span>
                ))}
              </div>

              <div
                role="grid"
                aria-label={tUi("Questions answered per day over the last 12 months")}
                aria-rowcount={7}
                className="flex flex-col gap-[3px]"
              >
                {/* month labels */}
                <div
                  aria-hidden
                  className="grid h-[16px] gap-[3px] text-[10px] leading-[16px] text-qcm-muted dark:text-muted-foreground"
                  style={{ gridTemplateColumns: `repeat(${model.weeks.length}, 12px)` }}
                >
                  {model.monthMarks.map((m) => (
                    <span
                      key={`${m.week}-${m.label}`}
                      className="whitespace-nowrap"
                      style={{ gridColumn: `${m.week + 1} / span 3`, gridRow: 1 }}
                    >
                      <T>{m.label}</T>
                    </span>
                  ))}
                </div>

                {rows.map((cells, r) => (
                  <div
                    key={r}
                    role="row"
                    aria-label={WEEKDAYS[r]}
                    className="grid gap-[3px]"
                    style={{ gridTemplateColumns: `repeat(${model.weeks.length}, 12px)` }}
                  >
                    {cells.map((cell, c) =>
                      cell ? (
                        <div
                          key={cell.date}
                          role="gridcell"
                          ref={(el) => {
                            if (el) cellRefs.current.set(`${r}-${c}`, el);
                            else cellRefs.current.delete(`${r}-${c}`);
                          }}
                          tabIndex={focusPos.r === r && focusPos.c === c ? 0 : -1}
                          aria-label={describe(cell)}
                          title={describe(cell)}
                          onMouseEnter={() => setActive({ r, c })}
                          onMouseLeave={() => setActive(null)}
                          onClick={() => {
                            setActive({ r, c });
                            setFocusPos({ r, c });
                          }}
                          onFocus={() => {
                            setActive({ r, c });
                            setFocusPos({ r, c });
                          }}
                          onKeyDown={(e) => onKeyDown(e, r, c)}
                          className={cn(
                            "size-3 cursor-pointer rounded-[3px] outline-none ring-offset-1 ring-offset-card focus-visible:ring-2 focus-visible:ring-qcm-blue",
                            LEVEL_CLASS[cell.level],
                            active?.r === r && active?.c === c && "ring-2 ring-ink/70 dark:ring-white/70"
                          )}
                        />
                      ) : (
                        <div key={`pad-${c}`} role="gridcell" aria-hidden className="size-3" />
                      )
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <p aria-live="polite" className="mt-2 min-h-[20px] text-sm text-ink dark:text-foreground">
            <T>{readout}</T>
          </p>

          {/* Legend: colour + the number range, so colour is never the only clue */}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-qcm-muted dark:text-muted-foreground">
            <span className="font-medium"><T>Answers per day:</T></span>
            {legendRanges().map((range, i) => (
              <span key={range} className="inline-flex items-center gap-1.5">
                <span className={cn("size-3 rounded-[3px]", LEVEL_CLASS[i])} aria-hidden />
                <T>{range}</T>
              </span>
            ))}
          </div>
        </>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[320px] text-sm">
            <caption className="sr-only"><T>Answers and study days per month, last 12 months</T></caption>
            <thead>
              <tr className="border-b border-black/10 text-left text-xs text-qcm-muted dark:border-white/10 dark:text-muted-foreground">
                <th scope="col" className="py-2 pr-4 font-medium"><T>Month</T></th>
                <th scope="col" className="py-2 pr-4 text-right font-medium"><T>Answers</T></th>
                <th scope="col" className="py-2 text-right font-medium"><T>Study days</T></th>
              </tr>
            </thead>
            <tbody>
              {[...model.months].reverse().map((m) => (
                <tr key={m.key} className="border-b border-black/5 last:border-0 dark:border-white/5">
                  <th scope="row" className="py-2 pr-4 text-left font-normal text-ink dark:text-foreground"><T>{m.label}</T></th>
                  <td className="py-2 pr-4 text-right tabular-nums text-ink dark:text-foreground">{m.answered}</td>
                  <td className="py-2 text-right tabular-nums text-ink dark:text-foreground">{m.activeDays}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AnalyticsCard>
  );
}
