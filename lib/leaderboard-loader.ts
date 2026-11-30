import { createClient } from "@/lib/supabase/server";
import type {
  AdminGroup,
  AdminRanking,
  AdminRankingRow,
  AdminSeason,
  AdminSettings,
  HistoryEntry,
  LeaderboardLive,
  LeaderboardLiveResult,
  LeaderboardNotOkStatus,
  LeaderboardPeriod,
  LeaderboardRow,
  LeaderboardScope,
} from "@/lib/leaderboard-types";

type Row = Record<string, unknown>;
type RpcResult = { data: unknown; error: { message: string } | null };
type RpcClient = {
  rpc: (fn: string, args?: Record<string, unknown>) => Promise<RpcResult>;
};

const NOT_OK: LeaderboardNotOkStatus[] = [
  "disabled",
  "not_onboarded",
  "scope_unavailable",
  "group_disabled",
  "no_content",
  "no_season",
];

/**
 * The signed-in student's ranking for a period + scope.
 *
 * Privacy: runs with the student's own session and calls a database function
 * that takes NO user id — the group is derived from auth.uid() inside the
 * database, and only first name + last initial, avatar and points come back.
 * Never throws: any failure (including "migration not run yet") is { ok:false }.
 */
export async function getLeaderboardLive(
  period: LeaderboardPeriod,
  scope: LeaderboardScope,
  limit = 50
): Promise<LeaderboardLiveResult> {
  try {
    const supabase = (await createClient()) as unknown as RpcClient;
    const { data, error } = await supabase.rpc("leaderboard_live", {
      p_period: period,
      p_scope: scope,
      p_limit: limit,
    });
    if (error) {
      console.error("[leaderboard] live failed:", error.message);
      return { ok: false };
    }
    const raw = data as Row | null;
    const status = String(raw?.status ?? "");

    if (status === "ok" && raw) {
      const me = (raw.me ?? {}) as Row;
      const rows = ((raw.rows ?? []) as Row[]).map(
        (r): LeaderboardRow => ({
          rank: Number(r.rank),
          name: String(r.name ?? "Student"),
          avatar: (r.avatar as string | null) ?? null,
          points: Number(r.points) || 0,
          isMe: r.is_me === true,
          gold: Number(r.gold) || 0,
          silver: Number(r.silver) || 0,
          bronze: Number(r.bronze) || 0,
        })
      );
      const live: LeaderboardLive = {
        status: "ok",
        period,
        scope,
        groupLabel: String(raw.group_label ?? ""),
        periodLabel: String(raw.period_label ?? ""),
        periodStart: String(raw.period_start ?? ""),
        periodEnd: String(raw.period_end ?? ""),
        total: Number(raw.total) || 0,
        me: {
          rank: me.rank == null ? null : Number(me.rank),
          points: Number(me.points) || 0,
        },
        crossEnabled: raw.cross_enabled === true,
        rows,
      };
      return { ok: true, data: live };
    }

    if ((NOT_OK as string[]).includes(status)) {
      return {
        ok: true,
        data: {
          status: status as LeaderboardNotOkStatus,
          groupLabel: (raw?.group_label as string | null) ?? null,
        },
      };
    }
    console.error("[leaderboard] unexpected response shape");
    return { ok: false };
  } catch (e) {
    console.error("[leaderboard] unexpected error:", e instanceof Error ? e.message : "unknown");
    return { ok: false };
  }
}

/**
 * Finalized (frozen) results. Row Level Security decides what each user may
 * see: a student gets only their own group's results, an admin gets all.
 * Winners' account ids are not readable (column privileges) — only the name
 * copied at finalization.
 */
export async function getHistory(limit = 36): Promise<HistoryEntry[] | null> {
  try {
    const supabase = await createClient();
    const { data: res, error } = await supabase
      .from("leaderboard_results")
      .select("id, period_kind, period_label, scope, group_label, participants, finalized_at, period_start")
      .order("period_start", { ascending: false })
      .limit(limit);
    if (error) {
      console.error("[leaderboard] history failed:", error.message);
      return null;
    }
    const results = (res ?? []) as unknown as Row[];
    if (results.length === 0) return [];

    const ids = results.map((r) => String(r.id));
    const { data: rows, error: rowsErr } = await supabase
      .from("leaderboard_result_rows")
      .select("result_id, rank, display_name, points")
      .in("result_id", ids)
      .lte("rank", 3);
    if (rowsErr) {
      console.error("[leaderboard] history rows failed:", rowsErr.message);
      return null;
    }
    const byResult = new Map<string, HistoryEntry["top"]>();
    for (const r of (rows ?? []) as unknown as Row[]) {
      const key = String(r.result_id);
      const list = byResult.get(key) ?? [];
      list.push({
        rank: Number(r.rank),
        name: String(r.display_name ?? "Student"),
        points: Number(r.points) || 0,
      });
      byResult.set(key, list);
    }

    return results.map((r) => ({
      id: String(r.id),
      kind: r.period_kind === "year" ? "year" : "month",
      periodLabel: String(r.period_label ?? ""),
      groupLabel: String(r.group_label ?? ""),
      scope: r.scope === "discipline" ? "discipline" : "university",
      participants: Number(r.participants) || 0,
      finalizedAt: String(r.finalized_at ?? ""),
      top: (byResult.get(String(r.id)) ?? []).sort((a, b) => a.rank - b.rank),
    }));
  } catch (e) {
    console.error("[leaderboard] history error:", e instanceof Error ? e.message : "unknown");
    return null;
  }
}

/* ------------------------------------------------------------------ */
/*  Admin                                                              */
/* ------------------------------------------------------------------ */

export type AdminOverview = {
  settings: AdminSettings;
  seasons: AdminSeason[];
  groups: AdminGroup[];
};

/** Settings, academic years and the on/off state of every group. Admin session (RLS). */
export async function getAdminOverview(): Promise<AdminOverview | null> {
  try {
    const supabase = await createClient();
    const [st, se, dg, py, ap, di, un] = await Promise.all([
      supabase.from("leaderboard_settings").select("enabled, cross_university_enabled").limit(1),
      supabase.from("leaderboard_seasons").select("id, label, starts_on, ends_on, is_active").order("starts_on", { ascending: false }),
      supabase.from("leaderboard_disabled_groups").select("program_year_id"),
      supabase.from("program_years").select("id, program_id, label, year_number, qcm_year_id, is_active"),
      supabase.from("academic_programs").select("id, discipline_id, university_id, is_active"),
      supabase.from("academic_disciplines").select("id, name"),
      supabase.from("universities").select("id, name"),
    ]);
    if (st.error || se.error || dg.error) {
      console.error("[leaderboard] admin overview failed:", (st.error ?? se.error ?? dg.error)?.message);
      return null;
    }

    const s = ((st.data ?? []) as unknown as Row[])[0];
    const settings: AdminSettings = {
      enabled: s ? s.enabled === true : true,
      crossUniversityEnabled: s ? s.cross_university_enabled === true : false,
    };

    const seasons = ((se.data ?? []) as unknown as Row[]).map((x) => ({
      id: String(x.id),
      label: String(x.label),
      startsOn: String(x.starts_on).slice(0, 10),
      endsOn: String(x.ends_on).slice(0, 10),
      isActive: x.is_active === true,
    }));

    const disabled = new Set(((dg.data ?? []) as unknown as Row[]).map((x) => String(x.program_year_id)));
    const disc = new Map(((di.data ?? []) as unknown as Row[]).map((x) => [String(x.id), String(x.name)]));
    const uni = new Map(((un.data ?? []) as unknown as Row[]).map((x) => [String(x.id), String(x.name)]));
    const prog = new Map(
      ((ap.data ?? []) as unknown as Row[]).map((x) => [
        String(x.id),
        { d: disc.get(String(x.discipline_id)) ?? "?", u: uni.get(String(x.university_id)) ?? "?", active: x.is_active === true },
      ])
    );

    const groups: AdminGroup[] = ((py.data ?? []) as unknown as Row[])
      .filter((x) => x.is_active === true && prog.get(String(x.program_id))?.active)
      .map((x) => {
        const p = prog.get(String(x.program_id))!;
        return {
          programYearId: String(x.id),
          label: `${p.d} · ${p.u} · ${String(x.label)}`,
          enabled: !disabled.has(String(x.id)),
          hasContent: x.qcm_year_id != null,
        };
      })
      .sort((a, b) => a.label.localeCompare(b.label));

    return { settings, seasons, groups };
  } catch (e) {
    console.error("[leaderboard] admin overview error:", e instanceof Error ? e.message : "unknown");
    return null;
  }
}

/** Any group's ranking for any month / academic year (admin only — checked in the database). */
export async function getAdminRanking(args: {
  period: LeaderboardPeriod;
  refDate: string | null; // YYYY-MM-DD, null = today
  scope: LeaderboardScope;
  programYearId: string;
}): Promise<AdminRanking | null> {
  try {
    const supabase = (await createClient()) as unknown as RpcClient;
    const { data, error } = await supabase.rpc("leaderboard_admin_live", {
      p_period: args.period,
      p_ref: args.refDate,
      p_scope: args.scope,
      p_program_year_id: args.programYearId,
    });
    if (error) {
      console.error("[leaderboard] admin ranking failed:", error.message);
      return null;
    }
    const raw = data as Row | null;
    const status = String(raw?.status ?? "");
    if (status === "ok" && raw) {
      return {
        status: "ok",
        groupLabel: String(raw.group_label ?? ""),
        periodLabel: String(raw.period_label ?? ""),
        periodStart: String(raw.period_start ?? ""),
        periodEnd: String(raw.period_end ?? ""),
        ended: raw.ended === true,
        finalized: raw.finalized === true,
        disabled: raw.disabled === true,
        contentLinked: raw.content_linked === true,
        rows: ((raw.rows ?? []) as Row[]).map(
          (r): AdminRankingRow => ({
            rank: Number(r.rank),
            name: String(r.name ?? "Student"),
            email: (r.email as string | null) ?? null,
            avatar: (r.avatar as string | null) ?? null,
            points: Number(r.points) || 0,
            answered: Number(r.answered) || 0,
          })
        ),
      };
    }
    if (status === "unknown_group" || status === "no_season") {
      return { status, groupLabel: (raw?.group_label as string | null) ?? null };
    }
    return null;
  } catch (e) {
    console.error("[leaderboard] admin ranking error:", e instanceof Error ? e.message : "unknown");
    return null;
  }
}
