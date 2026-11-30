import { createClient } from "@/lib/supabase/server";

const DOW = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

function startOfWeekMonday(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const day = (x.getDay() + 6) % 7; // 0 = Monday
  x.setDate(x.getDate() - day);
  return x;
}

function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  const mins = Math.max(1, Math.round((Date.now() - then) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return `${days}d ago`;
}

type AttemptRow = {
  id: string;
  module_id: string | null;
  score: number | string | null;
  question_count: number | null;
  submitted_at: string | null;
};

async function loadSubmittedAttempts(userId: string): Promise<AttemptRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("qcm_attempts")
    .select("id, module_id, score, question_count, submitted_at")
    .eq("user_id", userId)
    .eq("status", "submitted")
    .order("submitted_at", { ascending: false });
  return (data ?? []) as unknown as AttemptRow[];
}

/** Weekly QCM performance: average score per weekday (Mon–Sun) this week. */
export async function getWeeklyPerformance(
  userId: string
): Promise<{ day: string; value: number }[]> {
  const attempts = await loadSubmittedAttempts(userId);
  const weekStart = startOfWeekMonday(new Date());
  const labels = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
  const sums = new Array(7).fill(0);
  const counts = new Array(7).fill(0);

  for (const a of attempts) {
    if (!a.submitted_at) continue;
    const t = new Date(a.submitted_at);
    const diffDays = Math.floor((t.getTime() - weekStart.getTime()) / 86400000);
    if (diffDays < 0 || diffDays > 6) continue;
    sums[diffDays] += Number(a.score ?? 0);
    counts[diffDays] += 1;
  }

  return labels.map((day, i) => ({
    day,
    value: counts[i] ? Math.round(sums[i] / counts[i]) : 0,
  }));
}

export type Activity = {
  id: string;
  title: string;
  meta: string;
  time: string;
  kind: "exam" | "video";
};

/** Recent QCM sessions as an activity feed (newest first). */
export async function getRecentActivities(
  userId: string,
  limit = 5
): Promise<Activity[]> {
  const attempts = (await loadSubmittedAttempts(userId)).slice(0, limit);
  if (attempts.length === 0) return [];

  // Resolve module names.
  const moduleIds = Array.from(
    new Set(attempts.map((a) => a.module_id).filter((m): m is string => Boolean(m)))
  );
  const names = new Map<string, string>();
  if (moduleIds.length) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("qcm_modules")
      .select("id, title")
      .in("id", moduleIds);
    for (const m of (data ?? []) as unknown as { id: string; title: string }[]) {
      names.set(m.id, m.title);
    }
  }

  return attempts.map((a) => ({
    id: a.id,
    title: a.module_id ? names.get(a.module_id) ?? "QCM Session" : "QCM Session",
    meta: `Score: ${Math.round(Number(a.score ?? 0))}%`,
    time: a.submitted_at ? relativeTime(a.submitted_at) : "",
    kind: "exam" as const,
  }));
}

/** Real study activity this week: questions answered per weekday + total. */
export async function getStudyActivity(userId: string): Promise<{
  total: number;
  caption: string;
  bars: number[];
  highlightIndex: number;
}> {
  const attempts = await loadSubmittedAttempts(userId);
  const weekStart = startOfWeekMonday(new Date());
  const perDay = new Array(7).fill(0);

  for (const a of attempts) {
    if (!a.submitted_at) continue;
    const diffDays = Math.floor(
      (new Date(a.submitted_at).getTime() - weekStart.getTime()) / 86400000
    );
    if (diffDays < 0 || diffDays > 6) continue;
    perDay[diffDays] += a.question_count ?? 0;
  }

  const total = perDay.reduce((s, n) => s + n, 0);
  const max = Math.max(1, ...perDay);
  const bars = perDay.map((n) => Math.round((n / max) * 100));
  const todayIdx = (new Date().getDay() + 6) % 7;

  return { total, caption: "Questions this week", bars, highlightIndex: todayIdx };
}
