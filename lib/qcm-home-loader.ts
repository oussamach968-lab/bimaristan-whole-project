import { unstable_cache } from "next/cache";

import { createClient, createAdminClient } from "@/lib/supabase/server";

export type HomeStreakDay = { label: string; state: "done" | "active" | "todo" };
export type HomePerfRow = {
  id: string;
  topic: string;
  date: string;
  questions: number;
  score: number;
  tone: "teal" | "neutral";
};
export type HomeGap = {
  id: string;
  topic: string;
  score: number;
  tone: "danger" | "warn" | "ok";
  filled: number;
};

export type QcmHome = {
  accuracy: { value: string; progress: number; answered: number };
  percentile: { rank: string; caption: string };
  streak: { days: string; week: HomeStreakDay[] };
  recent: HomePerfRow[];
  gaps: HomeGap[];
  hasData: boolean;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const DOW = ["S", "M", "T", "W", "T", "F", "S"];

function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

type UserAvg = { user_id: string; avg: number };

/**
 * Average score of every student who has submitted attempts. Uses the database
 * function from 0048 when it exists (fast, no row limit); otherwise falls back
 * to reading the attempts like before. Cached for 5 minutes.
 */
const getAllUserAverages = unstable_cache(
  async (): Promise<UserAvg[]> => {
    const admin = createAdminClient() as unknown as {
      rpc: (fn: string) => Promise<{ data: { user_id: string; avg_score: number | string | null }[] | null; error: { message: string } | null }>;
      from: (t: string) => {
        select: (c: string) => {
          eq: (k: string, v: string) => Promise<{ data: { user_id: string; score: number | string | null }[] | null }>;
        };
      };
    };
    const viaRpc = await admin.rpc("qcm_user_average_scores");
    if (!viaRpc.error && viaRpc.data) {
      return viaRpc.data.map((r) => ({ user_id: r.user_id, avg: Number(r.avg_score ?? 0) }));
    }
    const { data } = await admin.from("qcm_attempts").select("user_id, score").eq("status", "submitted");
    const by = new Map<string, { sum: number; n: number }>();
    for (const r of data ?? []) {
      const cur = by.get(r.user_id) ?? { sum: 0, n: 0 };
      cur.sum += Number(r.score ?? 0);
      cur.n += 1;
      by.set(r.user_id, cur);
    }
    return Array.from(by.entries()).map(([user_id, v]) => ({ user_id, avg: v.sum / v.n }));
  },
  ["qcm-all-user-averages"],
  { revalidate: 300 }
);

export async function getQcmHome(userId: string): Promise<QcmHome> {
  const supabase = await createClient();

  // ---- Accuracy (correct / total answers) -------------------------------
  // Counted by the database instead of downloading every answer row.
  // ---- Attempts (for streak, recent, gaps): the latest 400 are plenty ------
  const [totalRes, correctRes, attRes] = await Promise.all([
    supabase.from("qcm_attempt_answers").select("*", { count: "exact", head: true }),
    supabase
      .from("qcm_attempt_answers")
      .select("*", { count: "exact", head: true })
      .eq("is_correct", true),
    supabase
      .from("qcm_attempts")
      .select("id, module_id, score, question_count, submitted_at")
      .eq("status", "submitted")
      .order("submitted_at", { ascending: false })
      .limit(400),
  ]);
  const answered = totalRes.count ?? 0;
  const correct = correctRes.count ?? 0;
  const accuracyPct = answered ? Math.round((correct / answered) * 1000) / 10 : 0;
  const attempts = (attRes.data ?? []) as unknown as {
    id: string;
    module_id: string;
    score: number | string | null;
    question_count: number | null;
    submitted_at: string | null;
  }[];

  // ---- Streak: consecutive days (ending today or yesterday) -------------
  const days = new Set<string>();
  for (const a of attempts) if (a.submitted_at) days.add(a.submitted_at.slice(0, 10));
  let streakDays = 0;
  const cursor = new Date();
  if (!days.has(dayKey(cursor)) && days.has(dayKey(new Date(Date.now() - DAY_MS)))) {
    cursor.setTime(cursor.getTime() - DAY_MS); // streak counts up to yesterday
  }
  while (days.has(dayKey(cursor))) {
    streakDays++;
    cursor.setTime(cursor.getTime() - DAY_MS);
  }
  // last 5 days strip
  const week: HomeStreakDay[] = [];
  const todayKey = dayKey(new Date());
  for (let i = 4; i >= 0; i--) {
    const d = new Date(Date.now() - i * DAY_MS);
    const k = dayKey(d);
    week.push({
      label: DOW[d.getDay()],
      state: days.has(k) ? "done" : k === todayKey ? "active" : "todo",
    });
  }

  // ---- Module titles for recent + gaps ----------------------------------
  const moduleIds = Array.from(new Set(attempts.map((a) => a.module_id).filter(Boolean)));
  const titleById = new Map<string, string>();
  if (moduleIds.length) {
    const { data: mods } = await supabase
      .from("qcm_modules")
      .select("id, title")
      .in("id", moduleIds);
    for (const m of (mods ?? []) as unknown as { id: string; title: string }[]) {
      titleById.set(m.id, m.title);
    }
  }

  // ---- Recent performance (latest 5) ------------------------------------
  const recent: HomePerfRow[] = attempts.slice(0, 5).map((a) => {
    const score = Math.round(Number(a.score ?? 0));
    return {
      id: a.id,
      topic: titleById.get(a.module_id) ?? "Session",
      date: a.submitted_at
        ? new Date(a.submitted_at).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          })
        : "—",
      questions: a.question_count ?? 0,
      score,
      tone: score >= 70 ? "teal" : "neutral",
    };
  });

  // ---- Knowledge gaps: lowest-scoring modules ---------------------------
  const byModule = new Map<string, { sum: number; n: number }>();
  for (const a of attempts) {
    const s = Number(a.score ?? 0);
    const cur = byModule.get(a.module_id) ?? { sum: 0, n: 0 };
    cur.sum += s;
    cur.n += 1;
    byModule.set(a.module_id, cur);
  }
  const gaps: HomeGap[] = Array.from(byModule.entries())
    .map(([mid, v]) => {
      const score = Math.round(v.sum / v.n);
      const tone: HomeGap["tone"] = score < 50 ? "danger" : score < 70 ? "warn" : "ok";
      const filled = score < 50 ? 1 : score < 70 ? 2 : 3;
      return { id: mid, topic: titleById.get(mid) ?? "Module", score, tone, filled };
    })
    .filter((g) => g.score < 75)
    .sort((a, b) => a.score - b.score)
    .slice(0, 3);

  // ---- Percentile (server-side across all users) ------------------------
  // The per-student averages are computed once and shared for 5 minutes, so the
  // page no longer scans every attempt of every student on each visit.
  let percentileRank = "—";
  let percentileCaption = "Complete sessions to rank";
  if (answered) {
    try {
      const avgs = await getAllUserAverages();
      const mine = avgs.find((r) => r.user_id === userId);
      let myAvg = mine ? mine.avg : 0;
      if (!mine && attempts.length) {
        myAvg = attempts.reduce((s, a) => s + Number(a.score ?? 0), 0) / attempts.length;
      }
      const others = avgs.map((r) => r.avg);
      const beaten = others.filter((avg) => myAvg >= avg).length;
      const pct = others.length ? Math.round((beaten / others.length) * 100) : 100;
      percentileRank = `TOP ${Math.max(1, 100 - pct)}%`;
      percentileCaption = `Better than ${Math.max(0, pct - (others.length ? 1 : 0))}% of students`;
    } catch {
      // leave defaults
    }
  }

  return {
    accuracy: { value: `${accuracyPct}%`, progress: Math.round(accuracyPct), answered },
    percentile: { rank: percentileRank, caption: percentileCaption },
    streak: { days: `${streakDays} ${streakDays === 1 ? "Day" : "Days"}`, week },
    recent,
    gaps,
    hasData: answered > 0,
  };
}

/**
 * Light version for the dashboard: only the streak and the percentile.
 * One small query plus the shared (cached) averages, so the dashboard stays fast.
 */
export type QcmQuick = {
  hasData: boolean;
  streakDays: number;
  percentileRank: string;
  percentileCaption: string;
};

export async function getQcmQuick(userId: string): Promise<QcmQuick> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("qcm_attempts")
    .select("score, submitted_at")
    .eq("status", "submitted")
    .order("submitted_at", { ascending: false })
    .limit(400);
  const attempts = (data ?? []) as unknown as { score: number | string | null; submitted_at: string | null }[];

  const days = new Set<string>();
  for (const a of attempts) if (a.submitted_at) days.add(a.submitted_at.slice(0, 10));
  let streakDays = 0;
  const cursor = new Date();
  if (!days.has(dayKey(cursor)) && days.has(dayKey(new Date(Date.now() - DAY_MS)))) {
    cursor.setTime(cursor.getTime() - DAY_MS);
  }
  while (days.has(dayKey(cursor))) {
    streakDays++;
    cursor.setTime(cursor.getTime() - DAY_MS);
  }

  let percentileRank = "—";
  let percentileCaption = "Complete sessions to rank";
  if (attempts.length) {
    try {
      const avgs = await getAllUserAverages();
      const mine = avgs.find((r) => r.user_id === userId);
      const myAvg = mine
        ? mine.avg
        : attempts.reduce((s, a) => s + Number(a.score ?? 0), 0) / attempts.length;
      const others = avgs.map((r) => r.avg);
      const beaten = others.filter((avg) => myAvg >= avg).length;
      const pct = others.length ? Math.round((beaten / others.length) * 100) : 100;
      percentileRank = `TOP ${Math.max(1, 100 - pct)}%`;
      percentileCaption = `Better than ${Math.max(0, pct - (others.length ? 1 : 0))}% of students`;
    } catch {
      /* keep the defaults */
    }
  }
  return { hasData: attempts.length > 0, streakDays, percentileRank, percentileCaption };
}
