import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { LeaderboardFilters } from "@/components/leaderboard/filters";
import { HistoryList } from "@/components/leaderboard/history-list";
import { HowPoints } from "@/components/leaderboard/how-points";
import { MyRankCard } from "@/components/leaderboard/my-rank-card";
import { Podium } from "@/components/leaderboard/podium";
import { RankList } from "@/components/leaderboard/rank-list";
import {
  HistoryEmpty,
  LeaderboardEmpty,
  LeaderboardError,
  LeaderboardNotice,
} from "@/components/leaderboard/states";
import { getHistory, getLeaderboardLive } from "@/lib/leaderboard-loader";
import { parsePeriod, parseScope } from "@/lib/leaderboard-types";
import { requireUser } from "@/lib/supabase/auth";

import { T } from "@/components/i18n/lang-provider";
export const metadata: Metadata = { title: "Leaderboard — Bimaristan" };
// Personal data: never cache across users.
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function LeaderboardPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser();
  if (user.role === "super_admin" || user.role === "admin") {
    redirect("/dashboard/admin/leaderboard");
  }

  const sp = await searchParams;
  const view = first(sp.view) === "history" ? "history" : "rankings";
  const period = parsePeriod(first(sp.period));
  const scope = parseScope(first(sp.scope));

  const subtitle = "Student rankings";

  if (user.role !== "student") {
    return (
      <DashboardShell title="Leaderboard" subtitle={subtitle}>
        <LeaderboardNotice title="The leaderboard is for student accounts.">
          <T>Staff accounts aren&apos;t ranked. Admins can manage it from the admin area.</T>
        </LeaderboardNotice>
      </DashboardShell>
    );
  }

  /* ------------------------------ history ------------------------------ */
  if (view === "history") {
    const entries = await getHistory();
    return (
      <DashboardShell title="Leaderboard" subtitle={subtitle}>
        <div className="space-y-5">
          <LeaderboardFilters view="history" period={period} scope={scope} showScope={false} />
          {entries === null ? (
            <LeaderboardError />
          ) : entries.length === 0 ? (
            <HistoryEmpty />
          ) : (
            <HistoryList entries={entries} />
          )}
        </div>
      </DashboardShell>
    );
  }

  /* ------------------------------ rankings ----------------------------- */
  const result = await getLeaderboardLive(period, scope);
  const live = result.ok ? result.data : null;
  const okData = live && live.status === "ok" ? live : null;
  const showScope = scope === "discipline" || !!okData?.crossEnabled;

  return (
    <DashboardShell title="Leaderboard" subtitle={subtitle}>
      <div className="space-y-5">
        <LeaderboardFilters view="rankings" period={period} scope={scope} showScope={showScope} />

        {!live ? (
          <LeaderboardError />
        ) : okData ? (
          <>
            <MyRankCard data={okData} />
            {okData.rows.length === 0 ? (
              <LeaderboardEmpty periodLabel={okData.periodLabel} />
            ) : (
              <>
                <Podium top={okData.rows.filter((r) => r.rank <= 3)} />
                <RankList rows={okData.rows.filter((r) => r.rank > 3)} />
              </>
            )}
            <HowPoints />
          </>
        ) : live.status === "disabled" ? (
          <LeaderboardNotice title="The leaderboard is switched off for now.">
            <T>Keep practising — your answers are still saved.</T>
          </LeaderboardNotice>
        ) : live.status === "not_onboarded" ? (
          <LeaderboardNotice
            title="Complete your academic profile to join the leaderboard"
            action={{ href: "/onboarding", label: "Complete my profile" }}
          >
            <T>Rankings compare students in the same university and year, so we need to know yours.</T>
          </LeaderboardNotice>
        ) : live.status === "group_disabled" ? (
          <LeaderboardNotice title="Rankings aren't open for your year yet">
            <T>{live.groupLabel ? `${live.groupLabel}. ` : ""}</T><T>Please check back later.</T>
          </LeaderboardNotice>
        ) : live.status === "no_content" ? (
          <LeaderboardNotice title="Your year can't be ranked yet">
            {live.groupLabel ? `${live.groupLabel} ` : <T>{"Your year "}</T>}<T>doesn&apos;t have QCM content linked yet.</T>
          </LeaderboardNotice>
        ) : live.status === "no_season" ? (
          <LeaderboardNotice
            title="No academic year is set up yet"
            action={{ href: "/dashboard/leaderboard", label: "See this month's ranking" }}
          >
            <T>The admins haven&apos;t set the dates of the current academic year.</T>
          </LeaderboardNotice>
        ) : (
          <LeaderboardNotice
            title="That ranking isn't available"
            action={{ href: "/dashboard/leaderboard", label: "Back to my university" }}
          >
            <T>Ranking across universities is not enabled.</T>
          </LeaderboardNotice>
        )}
      </div>
    </DashboardShell>
  );
}
