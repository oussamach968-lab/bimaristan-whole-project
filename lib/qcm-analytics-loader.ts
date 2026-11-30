import { createClient } from "@/lib/supabase/server";
import {
  HEATMAP_DAYS,
  MISTAKES_PREVIEW_COUNT,
} from "@/lib/qcm-analytics-config";
import type {
  AnalyticsOverviewRaw,
  AnalyticsResult,
  DailyRow,
  MistakesRaw,
  ModuleRow,
} from "@/lib/qcm-analytics-types";

type RpcResult = { data: unknown; error: { message: string } | null };
type RpcClient = {
  rpc: (fn: string, args?: Record<string, unknown>) => Promise<RpcResult>;
};

/**
 * Loads the signed-in student's QCM analytics.
 *
 * Privacy: this runs with the student's own session (cookie), calls four
 * read-only database functions that take NO user id and filter on auth.uid()
 * inside the database. The result is never cached or shared between users.
 *
 * Never throws: any failure (including "migration 0032 not run yet") returns
 * { ok: false } so the dashboard keeps working and shows a retry card.
 */
export async function getQcmAnalytics(): Promise<AnalyticsResult> {
  try {
    const supabase = (await createClient()) as unknown as RpcClient;

    const [overview, daily, modules, mistakes] = await Promise.all([
      supabase.rpc("qcm_analytics_overview"),
      supabase.rpc("qcm_analytics_daily", { p_days: HEATMAP_DAYS }),
      supabase.rpc("qcm_analytics_modules"),
      supabase.rpc("qcm_analytics_mistakes", { p_limit: MISTAKES_PREVIEW_COUNT }),
    ]);

    const failed = [overview, daily, modules, mistakes].find((r) => r.error);
    if (failed?.error) {
      // Message only (no user data) so it is safe to log.
      console.error("[qcm-analytics] query failed:", failed.error.message);
      return { ok: false };
    }

    const ov = overview.data as AnalyticsOverviewRaw | null;
    const mi = mistakes.data as MistakesRaw | null;
    if (!ov || typeof ov.today !== "string" || !mi) {
      console.error("[qcm-analytics] unexpected response shape");
      return { ok: false };
    }

    return {
      ok: true,
      data: {
        overview: ov,
        daily: (daily.data ?? []) as DailyRow[],
        modules: (modules.data ?? []) as ModuleRow[],
        mistakes: { total: Number(mi.total) || 0, items: mi.items ?? [] },
      },
    };
  } catch (e) {
    console.error(
      "[qcm-analytics] unexpected error:",
      e instanceof Error ? e.message : "unknown"
    );
    return { ok: false };
  }
}
