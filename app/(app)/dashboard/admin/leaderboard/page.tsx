import type { Metadata } from "next";
import Link from "next/link";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { HistoryList } from "@/components/leaderboard/history-list";
import { HistoryEmpty, LeaderboardError } from "@/components/leaderboard/states";
import {
  getAdminOverview,
  getAdminRanking,
  getHistory,
} from "@/lib/leaderboard-loader";
import { isIsoDate, isUuid, parsePeriod, parseScope } from "@/lib/leaderboard-types";
import { lastDayLabel } from "@/lib/leaderboard-format";
import { requireRole } from "@/lib/supabase/auth";

import { FinalizeCard, GroupsCard, SeasonsCard, SettingsCard } from "./leaderboard-manager";

export const metadata: Metadata = { title: "Leaderboard — Bimaristan Admin" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const card = "hairline min-w-0 rounded-card border bg-card p-5 shadow-card sm:p-6";
const input =
  "h-10 w-full rounded-btn border border-qcm-line bg-card px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:border-white/15 dark:text-foreground";

/** YYYY-MM of "now" in Algeria time. */
function currentMonthAlgiers(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Algiers",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "1970";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  return `${y}-${m}`;
}

export default async function AdminLeaderboardPage({ searchParams }: { searchParams: SearchParams }) {
  await requireRole(["super_admin", "admin"]);
  const sp = await searchParams;

  const [overview, history] = await Promise.all([getAdminOverview(), getHistory(60)]);

  if (!overview) {
    return (
      <DashboardShell title="Leaderboard" subtitle="Admin controls">
        <LeaderboardError />
        <p className="mt-4 text-sm text-qcm-muted dark:text-muted-foreground">
          If you have not run migrations 0033 and 0034 in Supabase yet, run them first.
        </p>
      </DashboardShell>
    );
  }

  /* ---- ranking preview (GET form) ---- */
  const currentMonth = currentMonthAlgiers();
  const pPeriod = parsePeriod(first(sp.period));
  const pScope = parseScope(first(sp.scope));
  const group = first(sp.group);
  const month = first(sp.month);
  const seasonStart = first(sp.season);
  const groupId = isUuid(group) ? group : overview.groups[0]?.programYearId ?? null;
  const monthValue = month && /^\d{4}-\d{2}$/.test(month) ? month : currentMonth;
  const refDate =
    pPeriod === "month"
      ? `${monthValue}-15`
      : isIsoDate(seasonStart)
        ? seasonStart
        : null; // null = today's academic year

  const ranking = groupId
    ? await getAdminRanking({ period: pPeriod, refDate, scope: pScope, programYearId: groupId })
    : null;

  return (
    <DashboardShell title="Leaderboard" subtitle="Admin controls">
      <div className="space-y-5">
        <div className="grid gap-5 lg:grid-cols-2">
          <SettingsCard settings={overview.settings} />
          <SeasonsCard seasons={overview.seasons} />
        </div>

        <GroupsCard groups={overview.groups} />

        {/* ---------------- ranking preview ---------------- */}
        <section className={card} aria-label="Ranking preview">
          <h2 className="text-base font-medium text-ink dark:text-foreground sm:text-lg">Rankings (admin view)</h2>
          <p className="mt-1 text-sm text-qcm-muted dark:text-muted-foreground">
            Live points for any group and any month or academic year, including students&apos; emails
            (admins only). Nothing here changes any result.
          </p>

          <form method="get" className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto] lg:items-end">
            <label className="block text-sm">
              <span className="mb-1 block text-qcm-muted dark:text-muted-foreground">Group</span>
              <select name="group" defaultValue={groupId ?? ""} className={input}>
                {overview.groups.map((g) => (
                  <option key={g.programYearId} value={g.programYearId}>
                    {g.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-qcm-muted dark:text-muted-foreground">Board</span>
              <select name="scope" defaultValue={pScope} className={input}>
                <option value="university">This university</option>
                <option value="discipline">All universities</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-qcm-muted dark:text-muted-foreground">Period</span>
              <select name="period" defaultValue={pPeriod} className={input}>
                <option value="month">Month</option>
                <option value="year">Academic year</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-qcm-muted dark:text-muted-foreground">Month / year</span>
              {pPeriod === "month" ? (
                <input name="month" type="month" defaultValue={monthValue} className={input} />
              ) : (
                <select name="season" defaultValue={seasonStart ?? ""} className={input}>
                  <option value="">Current academic year</option>
                  {overview.seasons.map((s) => (
                    <option key={s.id} value={s.startsOn}>
                      {s.label}
                    </option>
                  ))}
                </select>
              )}
            </label>
            <button
              type="submit"
              className="inline-flex h-10 items-center justify-center rounded-btn bg-primary px-4 text-sm font-medium text-white hover:opacity-90"
            >
              Show
            </button>
          </form>
          <p className="mt-2 text-xs text-qcm-muted dark:text-muted-foreground">
            Tip: after changing &quot;Period&quot;, press Show once to switch the month / year field.
          </p>

          <div className="mt-4">
            {!groupId ? (
              <p className="text-sm text-qcm-muted dark:text-muted-foreground">No academic groups exist yet.</p>
            ) : ranking === null ? (
              <LeaderboardError />
            ) : ranking.status !== "ok" ? (
              <p className="rounded-btn bg-tint px-3 py-2 text-sm text-ink dark:bg-white/5 dark:text-foreground">
                {ranking.status === "no_season"
                  ? "No active academic year covers that date. Add one above."
                  : "That group could not be found."}
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <p className="font-medium text-ink dark:text-foreground">
                    {ranking.groupLabel} · {ranking.periodLabel}
                  </p>
                  <span className="text-qcm-muted dark:text-muted-foreground">ends {lastDayLabel(ranking.periodEnd)}</span>
                  <span
                    className={
                      ranking.ended
                        ? "rounded-full bg-tint px-2 py-0.5 text-xs font-medium text-primary"
                        : "rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-400/15 dark:text-amber-300"
                    }
                  >
                    {ranking.ended ? "Period ended" : "In progress"}
                  </span>
                  {ranking.finalized ? (
                    <span className="rounded-full bg-qcm-teal/10 px-2 py-0.5 text-xs font-medium text-qcm-teal">
                      Finalized
                    </span>
                  ) : null}
                  {ranking.disabled ? (
                    <span className="rounded-full bg-qcm-danger/10 px-2 py-0.5 text-xs font-medium text-qcm-danger">
                      Group switched off
                    </span>
                  ) : null}
                </div>
                {!ranking.contentLinked ? (
                  <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">
                    This group has no QCM content linked, so nobody can score.
                  </p>
                ) : null}

                <div className="mt-3 overflow-x-auto rounded-card border border-qcm-line dark:border-white/10">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead className="bg-tint text-qcm-muted dark:bg-white/5 dark:text-foreground/60">
                      <tr>
                        <th scope="col" className="w-14 px-4 py-2.5 font-medium">Rank</th>
                        <th scope="col" className="px-4 py-2.5 font-medium">Student</th>
                        <th scope="col" className="px-4 py-2.5 font-medium">Email</th>
                        <th scope="col" className="px-4 py-2.5 text-right font-medium">Answered</th>
                        <th scope="col" className="px-4 py-2.5 text-right font-medium">Points</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ranking.rows.map((r) => (
                        <tr key={r.rank} className="border-t border-qcm-line dark:border-white/10">
                          <td className="px-4 py-2.5 tabular-nums">{r.rank}</td>
                          <td className="px-4 py-2.5 font-medium text-ink dark:text-foreground">{r.name}</td>
                          <td className="px-4 py-2.5 text-qcm-muted dark:text-muted-foreground">{r.email ?? "—"}</td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-qcm-muted dark:text-muted-foreground">{r.answered}</td>
                          <td className="px-4 py-2.5 text-right font-bold tabular-nums text-primary">{r.points}</td>
                        </tr>
                      ))}
                      {ranking.rows.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-6 text-center text-qcm-muted dark:text-muted-foreground">
                            Nobody has scored in this group and period.
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
                <p className="mt-2 text-xs text-qcm-muted dark:text-muted-foreground">
                  &quot;Answered&quot; = different questions answered in the period (used as the first
                  tie-break: fewer is better).
                </p>
              </>
            )}
          </div>
        </section>

        <FinalizeCard seasons={overview.seasons} currentMonth={currentMonth} />

        {/* ---------------- history ---------------- */}
        <section aria-label="Finalized results">
          <h2 className="mb-3 text-base font-medium text-ink dark:text-foreground sm:text-lg">
            Finalized results
          </h2>
          {history === null ? (
            <LeaderboardError />
          ) : history.length === 0 ? (
            <HistoryEmpty />
          ) : (
            <HistoryList entries={history} />
          )}
        </section>

        <p className="text-xs text-qcm-muted dark:text-muted-foreground">
          Students see their own ranking at{" "}
          <Link href="/dashboard/leaderboard" className="text-primary underline-offset-2 hover:underline">
            /dashboard/leaderboard
          </Link>
          . Admin accounts are not ranked.
        </p>
      </div>
    </DashboardShell>
  );
}
