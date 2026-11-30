/**
 * Settings for the QCM analytics section of the student dashboard.
 * Change the numbers here — nothing else needs editing.
 */

/**
 * Calendar days are counted in this time zone (Algeria, UTC+1, no daylight
 * saving). It MUST match the zone used inside supabase/migrations/0032.
 */
export const ANALYTICS_TIME_ZONE = "Africa/Algiers";

/** How many days the heatmap covers (about 12 months). */
export const HEATMAP_DAYS = 365;

/**
 * Heatmap colour steps. A day with 0 answers is level 0 (empty). Otherwise the
 * level is the first step whose `max` is not exceeded.
 * Default: 1–4 → level 1, 5–14 → level 2, 15–29 → level 3, 30+ → level 4.
 */
export const HEATMAP_LEVEL_MAX = [4, 14, 29] as const;

/** Periods offered by the activity chart. */
export const CHART_PERIODS = [7, 30] as const;
export type ChartPeriod = (typeof CHART_PERIODS)[number];
export const DEFAULT_CHART_PERIOD: ChartPeriod = 7;

/**
 * A module is flagged "Needs revision" when its accuracy is BELOW this
 * percentage AND the student has answered at least MIN_ANSWERS questions in it.
 * With fewer answers the module shows "Not enough data yet" (no verdict).
 */
export const WEAK_MODULE_MAX_ACCURACY = 50;
export const WEAK_MODULE_MIN_ANSWERS = 20;

/** Modules shown before "Show all". */
export const MODULES_PREVIEW_COUNT = 6;

/** Mistakes shown in the dashboard notebook preview. */
export const MISTAKES_PREVIEW_COUNT = 5;
