"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { B2B_PRICES, dzd, type PromoDay } from "@/lib/b2b";
import { useT } from "@/components/i18n/lang-provider";
import { cn } from "@/lib/utils";

const MONTHS_FR = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Pick the days to show your ad. Only days the admin opened can be chosen; taken days are greyed out. */
export function PromoCalendar({ days, selected, onChange, lang }: { days: PromoDay[]; selected: string[]; onChange: (d: string[]) => void; lang: "fr" | "en" }) {
  const t = useT();
  const byDay = useMemo(() => new Map(days.map((d) => [d.day, d])), [days]);
  const firstOpen = days.find((d) => !d.taken)?.day ?? new Date().toISOString().slice(0, 10);
  const [month, setMonth] = useState(firstOpen.slice(0, 7)); // YYYY-MM
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const daysIn = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7; // Monday first
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  const shift = (n: number) => {
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    setMonth(d.toISOString().slice(0, 7));
  };
  const toggle = (d: string) => onChange(selected.includes(d) ? selected.filter((x) => x !== d) : [...selected, d].sort());
  const exam = selected.filter((d) => byDay.get(d)?.exam).length;
  const normal = selected.length - exam;
  const total = normal * B2B_PRICES.promote.day + exam * B2B_PRICES.promote.examDay;
  const weekdays = lang === "fr" ? ["L", "M", "M", "J", "V", "S", "D"] : ["M", "T", "W", "T", "F", "S", "S"];

  return (
    <div className="rounded-2xl border border-qcm-line bg-card p-4 dark:border-white/10 sm:p-5" data-testid="promo-calendar">
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => shift(-1)} aria-label={t("Previous month")} className="rounded-lg p-2 hover:bg-black/5 dark:hover:bg-white/10"><ChevronLeft className="size-4" /></button>
        <p className="font-semibold capitalize text-foreground" data-testid="cal-month">{(lang === "fr" ? MONTHS_FR : MONTHS_EN)[m - 1]} {y}</p>
        <button type="button" onClick={() => shift(1)} aria-label={t("Next month")} className="rounded-lg p-2 hover:bg-black/5 dark:hover:bg-white/10" data-testid="cal-next"><ChevronRight className="size-4" /></button>
      </div>
      <div className="mt-2 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-qcm-muted">
        {weekdays.map((w, i) => <span key={i}>{w}</span>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (!d) return <span key={i} />;
          const info = byDay.get(d);
          const on = selected.includes(d);
          const can = !!info && !info.taken;
          return (
            <button
              key={d}
              type="button"
              disabled={!can}
              onClick={() => toggle(d)}
              aria-pressed={on}
              aria-label={`${d}${info?.exam ? ` · ${t("exam day")}` : ""}${info?.taken ? ` · ${t("taken")}` : !info ? ` · ${t("not available")}` : ""}`}
              data-testid="cal-day"
              data-day={d}
              data-state={on ? "selected" : info?.taken ? "taken" : info ? (info.exam ? "exam" : "open") : "closed"}
              className={cn(
                "relative flex aspect-square flex-col items-center justify-center rounded-lg text-sm tabular-nums transition-colors",
                !info && "text-qcm-muted/50",
                info?.taken && "bg-black/5 text-qcm-muted line-through dark:bg-white/5",
                can && !on && !info?.exam && "border border-qcm-line bg-white text-foreground hover:border-qcm-blue dark:border-white/15 dark:bg-transparent",
                can && !on && info?.exam && "border border-amber-400 bg-amber-50 text-foreground hover:border-qcm-blue dark:bg-amber-500/10",
                on && "bg-qcm-blue font-bold text-white"
              )}
            >
              {Number(d.slice(8))}
              {info?.exam && !info.taken && <span className={cn("text-[8px] font-bold uppercase leading-none", on ? "text-white" : "text-amber-700 dark:text-amber-300")}>{t("Exam")}</span>}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-qcm-muted">
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded border border-qcm-line bg-white dark:bg-transparent" />{t("Available")} · {dzd(B2B_PRICES.promote.day)}</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded border border-amber-400 bg-amber-50" />{t("Exam day")} · {dzd(B2B_PRICES.promote.examDay)}</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded bg-black/10" />{t("Taken")}</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded bg-qcm-blue" />{t("Your days")}</span>
      </div>
      {days.length === 0 && <p className="mt-3 text-sm text-qcm-muted" data-testid="cal-empty">{t("No days are open yet. Send your request anyway and we will contact you.")}</p>}
      <p className="mt-3 text-sm font-semibold text-foreground" data-testid="cal-total">
        {selected.length
          ? t("{n} day(s) chosen ({e} exam day(s)) · Total {total}", { n: selected.length, e: exam, total: dzd(total) })
          : t("Tap the days you want.")}
      </p>
    </div>
  );
}
