/** Shapes returned by the leaderboard database functions (0034) and tables (0033). */

export type LeaderboardPeriod = "month" | "year";
export type LeaderboardScope = "university" | "discipline";

export const PERIODS: LeaderboardPeriod[] = ["month", "year"];
export const SCOPES: LeaderboardScope[] = ["university", "discipline"];

export function parsePeriod(v: unknown): LeaderboardPeriod {
  return v === "year" ? "year" : "month";
}
export function parseScope(v: unknown): LeaderboardScope {
  return v === "discipline" ? "discipline" : "university";
}

export type LeaderboardRow = {
  rank: number;
  name: string;
  avatar: string | null;
  points: number;
  isMe: boolean;
  gold: number;
  silver: number;
  bronze: number;
};

export type LeaderboardNotOkStatus =
  | "disabled"
  | "not_onboarded"
  | "scope_unavailable"
  | "group_disabled"
  | "no_content"
  | "no_season";

export type LeaderboardLive =
  | {
      status: "ok";
      period: LeaderboardPeriod;
      scope: LeaderboardScope;
      groupLabel: string;
      periodLabel: string;
      periodStart: string;
      periodEnd: string;
      total: number;
      me: { rank: number | null; points: number };
      crossEnabled: boolean;
      rows: LeaderboardRow[];
    }
  | { status: LeaderboardNotOkStatus; groupLabel: string | null };

export type LeaderboardLiveResult =
  | { ok: true; data: LeaderboardLive }
  | { ok: false };

export type HistoryEntry = {
  id: string;
  kind: LeaderboardPeriod;
  periodLabel: string;
  groupLabel: string;
  scope: LeaderboardScope;
  participants: number;
  finalizedAt: string;
  top: { rank: number; name: string; points: number }[];
};

/* ---- admin ---- */

export type AdminRankingRow = {
  rank: number;
  name: string;
  email: string | null;
  avatar: string | null;
  points: number;
  answered: number;
};

export type AdminRanking =
  | {
      status: "ok";
      groupLabel: string;
      periodLabel: string;
      periodStart: string;
      periodEnd: string;
      ended: boolean;
      finalized: boolean;
      disabled: boolean;
      contentLinked: boolean;
      rows: AdminRankingRow[];
    }
  | { status: "unknown_group" | "no_season"; groupLabel: string | null };

export type AdminSettings = {
  enabled: boolean;
  crossUniversityEnabled: boolean;
};

export type AdminSeason = {
  id: string;
  label: string;
  startsOn: string;
  endsOn: string;
  isActive: boolean;
};

export type AdminGroup = {
  programYearId: string;
  label: string; // "Medicine · Constantine · Year 3"
  enabled: boolean;
  hasContent: boolean;
};

export function isUuid(v: unknown): v is string {
  return (
    typeof v === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
  );
}
export function isIsoDate(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
}
