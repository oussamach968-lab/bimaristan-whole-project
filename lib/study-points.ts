import "server-only";

import { looseClient } from "@/lib/loose-db";
import { adminDb } from "@/lib/manual-payments";

/** Points needed and the discount they give on the MCQ subscription. */
export const POINT_TIERS = [
  { points: 1000, percent: 5 },
  { points: 2000, percent: 10 },
  { points: 3000, percent: 15 },
  { points: 4000, percent: 20 },
] as const;
export const DAILY_CAP = 200;

export type PointsSummary = { earned: number; today: number; spent: number; balance: number; cap: number };
export type PointsCode = { code: string; percent: number; points: number; expiresAt: string | null; used: boolean; expired: boolean; createdAt: string };

export async function pointsSummary(): Promise<PointsSummary | null> {
  const { data, error } = await (await looseClient()).rpc("study_points_summary", {});
  if (error || !data) return null;
  const d = data as Record<string, number | string>;
  return { earned: Number(d.earned) || 0, today: Number(d.today) || 0, spent: Number(d.spent) || 0, balance: Math.max(0, Number(d.balance) || 0), cap: Number(d.cap) || DAILY_CAP };
}

/** The codes this student made from his points (newest first). */
export async function pointsCodes(userId: string): Promise<PointsCode[]> {
  const db = adminDb();
  const { data } = await db.from("study_point_spends").select("points, percent, promo_code_id, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(20);
  const spends = (data ?? []) as { points: number; percent: number; promo_code_id: string; created_at: string }[];
  if (!spends.length) return [];
  const ids = spends.map((s) => s.promo_code_id);
  const [{ data: pc }, { data: used }] = await Promise.all([
    db.from("promo_codes").select("id, code, expires_at").in("id", ids),
    db.from("promo_redemptions").select("promo_code_id").in("promo_code_id", ids).eq("status", "used"),
  ]);
  const codes = new Map(((pc ?? []) as { id: string; code: string; expires_at: string | null }[]).map((c) => [c.id, c]));
  const usedSet = new Set(((used ?? []) as { promo_code_id: string }[]).map((u) => u.promo_code_id));
  return spends
    .filter((s) => codes.has(s.promo_code_id))
    .map((s) => {
      const c = codes.get(s.promo_code_id)!;
      return {
        code: c.code,
        percent: s.percent,
        points: s.points,
        expiresAt: c.expires_at,
        used: usedSet.has(s.promo_code_id),
        expired: !!c.expires_at && new Date(c.expires_at).getTime() <= Date.now(),
        createdAt: s.created_at,
      };
    });
}
