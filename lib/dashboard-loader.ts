import { createClient } from "@/lib/supabase/server";
import type { AppUser } from "@/lib/supabase/types";

export type DashboardData = {
  user: AppUser;
  studyYear: number | null;
  hasActiveSubscription: boolean;
  walletBalance: number;
  walletCurrency: string;
  coursesEnrolled: number;
  coursesCompleted: number;
  qcmSolved: number;
  qcmAvgScore: number | null;
};

const ORDINAL = ["", "1st", "2nd", "3rd", "4th", "5th", "6th", "7th"];

export function studyYearLabel(year: number | null): string {
  if (!year) return "MedSTUDENT";
  const ord = ORDINAL[year] ?? `${year}th`;
  return `${ord} MedSTUDENT`;
}

/**
 * Loads everything the student dashboard needs from real tables.
 * Each query is defensive: a missing/empty table yields 0, never a crash.
 */
export async function getDashboardData(user: AppUser): Promise<DashboardData> {
  const supabase = await createClient();
  const uid = user.id;

  const [
    studentProfile,
    wallet,
    activeSub,
    enrollments,
    completedEnrollments,
    attempts,
  ] = await Promise.all([
    supabase
      .from("student_profiles")
      .select("study_year")
      .eq("user_id", uid)
      .maybeSingle(),
    supabase
      .from("wallets")
      .select("balance, currency")
      .eq("user_id", uid)
      .maybeSingle(),
    // QCM subscriptions (per faculty + year). Active means not expired.
    supabase
      .from("qcm_subscriptions")
      .select("id")
      .eq("user_id", uid)
      .eq("status", "active")
      .gt("expires_at", new Date().toISOString())
      .limit(1),
    supabase
      .from("enrollments")
      .select("id", { count: "exact", head: true })
      .eq("student_id", uid),
    supabase
      .from("enrollments")
      .select("id", { count: "exact", head: true })
      .eq("student_id", uid)
      .eq("status", "active"),
    supabase
      .from("qcm_attempts")
      .select("question_count, score, status")
      .eq("user_id", uid)
      .eq("status", "submitted"),
  ]);

  const attemptRows = (attempts.data ?? []) as {
    question_count: number | null;
    score: number | null;
  }[];

  const qcmSolved = attemptRows.reduce(
    (sum, a) => sum + (a.question_count ?? 0),
    0
  );
  const scored = attemptRows.filter((a) => a.score != null);
  const qcmAvgScore = scored.length
    ? Math.round(
        scored.reduce((s, a) => s + Number(a.score), 0) / scored.length
      )
    : null;

  return {
    user,
    studyYear:
      (studentProfile.data as { study_year: number | null } | null)
        ?.study_year ?? null,
    hasActiveSubscription: (activeSub.data?.length ?? 0) > 0,
    walletBalance: Number(
      (wallet.data as { balance: number | null } | null)?.balance ?? 0
    ),
    walletCurrency:
      (wallet.data as { currency: string | null } | null)?.currency ?? "DZD",
    coursesEnrolled: enrollments.count ?? 0,
    coursesCompleted: completedEnrollments.count ?? 0,
    qcmSolved,
    qcmAvgScore,
  };
}
