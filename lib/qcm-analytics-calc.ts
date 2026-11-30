/**
 * Pure calculations for the QCM analytics section (no database, no React).
 *
 * Dates are plain 'YYYY-MM-DD' strings. They are never turned into local-time
 * Date objects, so the browser's own time zone can never shift a day.
 */
import {
  ANALYTICS_TIME_ZONE,
  HEATMAP_DAYS,
  HEATMAP_LEVEL_MAX,
  WEAK_MODULE_MAX_ACCURACY,
  WEAK_MODULE_MIN_ANSWERS,
} from "@/lib/qcm-analytics-config";
import type { DailyRow, ModuleRow } from "@/lib/qcm-analytics-types";

const MS_DAY = 86_400_000;

function toUtcMs(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromUtcMs(ms: number): string {
  const d = new Date(ms);
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${d.getUTCFullYear()}-${mm}-${dd}`;
}

/** Add (or subtract) whole calendar days to a 'YYYY-MM-DD' string. */
export function addDays(ymd: string, n: number): string {
  return fromUtcMs(toUtcMs(ymd) + n * MS_DAY);
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayMonday(ymd: string): number {
  const js = new Date(toUtcMs(ymd)).getUTCDay(); // 0 = Sunday
  return (js + 6) % 7;
}

/** Today's calendar date in the analytics time zone. */
export function todayInZone(now: Date = new Date()): string {
  // 'en-CA' formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ANALYTICS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

/** "Tue 21 Oct 2026" style label, built without any Date-in-local-time. */
export function formatDayLabel(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const wd = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][weekdayMonday(ymd)];
  return `${wd} ${d} ${MONTH_NAMES[m - 1]} ${y}`;
}

export function formatShortDay(ymd: string): string {
  const [, m, d] = ymd.split("-").map(Number);
  return `${d} ${MONTH_NAMES[m - 1]}`;
}

/** Calendar date ('YYYY-MM-DD') of an ISO timestamp, in the analytics zone. */
export function isoToZoneDay(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return todayInZone(d);
}

export function pct(part: number, whole: number): number | null {
  if (!whole) return null;
  return Math.round((part / whole) * 100);
}

// ---------------------------------------------------------------------------
// Heatmap
// ---------------------------------------------------------------------------

/** 0 = no activity, 1–4 = increasing activity. */
export function heatLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (count <= HEATMAP_LEVEL_MAX[0]) return 1;
  if (count <= HEATMAP_LEVEL_MAX[1]) return 2;
  if (count <= HEATMAP_LEVEL_MAX[2]) return 3;
  return 4;
}

export type HeatCell = {
  date: string;
  answered: number;
  correct: number;
  level: 0 | 1 | 2 | 3 | 4;
};

export type HeatmapModel = {
  /** Columns are weeks (Monday first); each has 7 slots, null = outside range. */
  weeks: (HeatCell | null)[][];
  /** Label for the first week column of each new month: [weekIndex, "Oct"]. */
  monthMarks: { week: number; label: string }[];
  /** Per-month totals, oldest first. */
  months: { key: string; label: string; answered: number; activeDays: number }[];
  totalAnswered: number;
  activeDays: number;
  startDate: string;
  endDate: string;
};

export function buildHeatmap(
  daily: DailyRow[],
  today: string,
  days: number = HEATMAP_DAYS
): HeatmapModel {
  const start = addDays(today, -(days - 1));
  const byDay = new Map<string, DailyRow>();
  for (const r of daily) byDay.set(r.activity_day, r);

  // Grid begins on the Monday on or before `start`.
  const gridStart = addDays(start, -weekdayMonday(start));
  const weeks: (HeatCell | null)[][] = [];
  const monthMarks: { week: number; label: string }[] = [];
  const monthAgg = new Map<
    string,
    { label: string; answered: number; activeDays: number }
  >();
  let totalAnswered = 0;
  let activeDays = 0;
  let lastMonthSeen = "";

  for (let cursor = gridStart; cursor <= today; ) {
    const col: (HeatCell | null)[] = [];
    for (let i = 0; i < 7; i++) {
      const date = addDays(cursor, i);
      if (date < start || date > today) {
        col.push(null);
        continue;
      }
      const row = byDay.get(date);
      const answered = row ? Number(row.answered_count) : 0;
      const correct = row ? Number(row.correct_count) : 0;
      col.push({ date, answered, correct, level: heatLevel(answered) });

      totalAnswered += answered;
      if (answered > 0) activeDays += 1;

      const key = date.slice(0, 7);
      const label = `${MONTH_NAMES[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;
      const agg = monthAgg.get(key) ?? { label, answered: 0, activeDays: 0 };
      agg.answered += answered;
      if (answered > 0) agg.activeDays += 1;
      monthAgg.set(key, agg);
    }

    // Month label above the first column that contains a day of a new month.
    const firstReal = col.find((c) => c !== null) as HeatCell | undefined;
    if (firstReal) {
      const key = firstReal.date.slice(0, 7);
      if (key !== lastMonthSeen) {
        monthMarks.push({
          week: weeks.length,
          label: MONTH_NAMES[Number(firstReal.date.slice(5, 7)) - 1],
        });
        lastMonthSeen = key;
      }
    }
    weeks.push(col);
    cursor = addDays(cursor, 7);
  }

  const months = Array.from(monthAgg.entries())
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([key, v]) => ({ key, ...v }));

  return {
    weeks,
    monthMarks,
    months,
    totalAnswered,
    activeDays,
    startDate: start,
    endDate: today,
  };
}

// ---------------------------------------------------------------------------
// Activity chart (7 / 30 days)
// ---------------------------------------------------------------------------

export type SeriesPoint = { date: string; answered: number; correct: number };

export type TrendKind = "up" | "down" | "same" | "none";

export type SeriesModel = {
  points: SeriesPoint[];
  total: number;
  correct: number;
  activeDays: number;
  max: number;
  previousTotal: number;
  trend: TrendKind;
  /** Rounded % change vs the previous period (null when previous was 0). */
  trendPct: number | null;
};

export function buildSeries(
  daily: DailyRow[],
  today: string,
  period: number
): SeriesModel {
  const byDay = new Map<string, DailyRow>();
  for (const r of daily) byDay.set(r.activity_day, r);

  const points: SeriesPoint[] = [];
  for (let i = period - 1; i >= 0; i--) {
    const date = addDays(today, -i);
    const row = byDay.get(date);
    points.push({
      date,
      answered: row ? Number(row.answered_count) : 0,
      correct: row ? Number(row.correct_count) : 0,
    });
  }

  let previousTotal = 0;
  for (let i = period; i < period * 2; i++) {
    const row = byDay.get(addDays(today, -i));
    if (row) previousTotal += Number(row.answered_count);
  }

  const total = points.reduce((s, p) => s + p.answered, 0);
  const correct = points.reduce((s, p) => s + p.correct, 0);
  const activeDays = points.filter((p) => p.answered > 0).length;
  const max = points.reduce((m, p) => Math.max(m, p.answered), 0);

  let trend: TrendKind;
  let trendPct: number | null = null;
  if (total === 0 && previousTotal === 0) trend = "none";
  else if (total === previousTotal) trend = "same";
  else trend = total > previousTotal ? "up" : "down";
  if (previousTotal > 0) {
    trendPct = Math.round(((total - previousTotal) / previousTotal) * 100);
  }

  return { points, total, correct, activeDays, max, previousTotal, trend, trendPct };
}

// ---------------------------------------------------------------------------
// Modules
// ---------------------------------------------------------------------------

export type ModuleStatus = "weak" | "ok" | "insufficient";

export type ModuleStat = {
  id: string;
  title: string;
  /** "Sétif · 3ème année · Unité 2" — keeps same-named modules apart. */
  context: string;
  answered: number;
  correct: number;
  accuracy: number; // 0–100, rounded
  status: ModuleStatus;
};

export function moduleStatus(answered: number, accuracy: number): ModuleStatus {
  if (answered < WEAK_MODULE_MIN_ANSWERS) return "insufficient";
  return accuracy < WEAK_MODULE_MAX_ACCURACY ? "weak" : "ok";
}

export function buildModuleStats(rows: ModuleRow[]): ModuleStat[] {
  const stats = rows.map((r): ModuleStat => {
    const answered = Number(r.answered_count);
    const correct = Number(r.correct_count);
    const accuracy = pct(correct, answered) ?? 0;
    return {
      id: r.module_id,
      title: r.module_title?.trim() || "Untitled module",
      context: [r.faculty_name, r.year_label, r.unit_title]
        .filter((x): x is string => Boolean(x && x.trim()))
        .join(" · "),
      answered,
      correct,
      accuracy,
      status: moduleStatus(answered, accuracy),
    };
  });

  const rank = (s: ModuleStat) => (s.status === "weak" ? 0 : 1);
  return stats.sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    if (a.status === "weak") return a.accuracy - b.accuracy || b.answered - a.answered;
    return b.answered - a.answered || a.title.localeCompare(b.title);
  });
}
