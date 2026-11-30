import { CHART_PERIODS, type ChartPeriod } from "@/lib/qcm-analytics-config";
import {
  buildHeatmap,
  buildModuleStats,
  buildSeries,
  type SeriesModel,
} from "@/lib/qcm-analytics-calc";
import { getQcmAnalytics } from "@/lib/qcm-analytics-loader";
import { ActivityChart } from "./activity-chart";
import { ActivityHeatmap } from "./activity-heatmap";
import { AnalyticsEmpty, AnalyticsError } from "./analytics-states";
import { MistakesNotebook } from "./mistakes-notebook";
import { ModulePerformance } from "./module-performance";
import { OverviewCards } from "./overview-cards";

import { T } from "@/components/i18n/lang-provider";
function Heading() {
  return (
    <h3 className="text-xl font-medium text-ink dark:text-foreground sm:text-body-lg">
      <T>Your QCM analytics</T>
    </h3>
  );
}

/**
 * Server component: loads the signed-in student's analytics and renders every
 * block. Wrap it in <Suspense> so the rest of the dashboard never waits for it.
 */
export async function QcmAnalyticsSection() {
  const result = await getQcmAnalytics();

  if (!result.ok) {
    return (
      <section className="space-y-4">
        <Heading />
        <AnalyticsError />
      </section>
    );
  }

  const { overview, daily, modules, mistakes } = result.data;

  if (overview.answered === 0 && mistakes.total === 0) {
    return (
      <section className="space-y-4">
        <Heading />
        <AnalyticsEmpty />
      </section>
    );
  }

  // "today" comes from the database (same Algiers calendar as the counts).
  const today = overview.today;
  const heatmap = buildHeatmap(daily, today);
  const series = Object.fromEntries(
    CHART_PERIODS.map((p) => [p, buildSeries(daily, today, p)])
  ) as Record<ChartPeriod, SeriesModel>;
  const moduleStats = buildModuleStats(modules);

  return (
    <section className="space-y-4" aria-label="QCM analytics">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <Heading />
        <p className="text-xs text-qcm-muted dark:text-muted-foreground">
          <T>Based on your submitted answers · days in Algeria time</T>
        </p>
      </div>

      <OverviewCards o={overview} />
      <ActivityHeatmap model={heatmap} />
      <ActivityChart series={series} />

      <div className="grid gap-4 lg:grid-cols-2">
        <ModulePerformance modules={moduleStats} />
        <MistakesNotebook mistakes={mistakes} />
      </div>

      <details className="hairline rounded-card border bg-card px-5 py-3 text-sm shadow-card">
        <summary className="cursor-pointer font-medium text-ink dark:text-foreground">
          <T>How these numbers are calculated</T>
        </summary>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs text-qcm-muted dark:text-muted-foreground">
          <li><T>Only submitted QCM sessions count. Sessions you leave without submitting are not saved.</T></li>
          <li><strong><T>Questions solved</T></strong> <T>counts every question you answered, including repeats. Skipped questions are not counted.</T></li>
          <li><strong><T>Accuracy</T></strong> <T>counts an answer as correct only when you picked every right option and no wrong one. A partly right answer counts as not correct, so this can be lower than your session score.</T></li>
          <li><T>Each day is a calendar day in Algeria time (Africa/Algiers).</T></li>
          <li><T>Modules are kept separate per faculty and year, even when two modules share a name.</T></li>
          <li><T>Your history starts from the QCM content reset; older attempts may no longer exist.</T></li>
        </ul>
      </details>
    </section>
  );
}
