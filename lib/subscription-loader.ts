import { createClient } from "@/lib/supabase/server";

export {
  DURATION_LABEL,
  DURATION_DAYS,
} from "@/lib/subscription-types";
export type {
  PlanDuration,
  SubFaculty,
  SubYear,
  SubPlan,
} from "@/lib/subscription-types";
import type { PlanDuration, SubFaculty, SubYear, SubPlan } from "@/lib/subscription-types";


/** Active faculties for the subscribe picker. */
export async function getSubFaculties(): Promise<SubFaculty[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("qcm_faculties")
    .select("id, name")
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  return ((data ?? []) as unknown as { id: string; name: string }[]).map((f) => ({
    id: f.id,
    name: f.name,
  }));
}

/** Active years (all faculties) for the subscribe picker. */
export async function getSubYears(): Promise<SubYear[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("qcm_years")
    .select("id, label, faculty_id")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });
  return ((data ?? []) as unknown as { id: string; label: string; faculty_id: string }[]).map(
    (y) => ({ id: y.id, label: y.label, facultyId: y.faculty_id })
  );
}

/** Active plans for the subscribe picker. */
export async function getActivePlans(): Promise<SubPlan[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("qcm_plans")
    .select("id, faculty_id, year_id, duration, price")
    .eq("is_active", true);
  return ((data ?? []) as unknown as {
    id: string;
    faculty_id: string;
    year_id: string;
    duration: PlanDuration;
    price: number | string;
  }[]).map((p) => ({
    id: p.id,
    facultyId: p.faculty_id,
    yearId: p.year_id,
    duration: p.duration,
    price: Number(p.price),
  }));
}

/**
 * Does this user have an ACTIVE, non-expired subscription for a given
 * faculty + year? This is the scoped access check the QCM gate uses.
 */
export async function hasActiveSubscriptionFor(
  userId: string,
  facultyId: string,
  yearId: string
): Promise<boolean> {
  const supabase = await createClient();
  const nowIso = new Date().toISOString();
  const { data } = await supabase
    .from("qcm_subscriptions")
    .select("id, expires_at")
    .eq("user_id", userId)
    .eq("faculty_id", facultyId)
    .eq("year_id", yearId)
    .eq("status", "active")
    .gt("expires_at", nowIso)
    .limit(1);
  return (data?.length ?? 0) > 0;
}

/** Any active subscription at all (used to decide whether to show the gate). */
export async function hasAnyActiveSubscription(userId: string): Promise<boolean> {
  const supabase = await createClient();
  const nowIso = new Date().toISOString();
  const { data } = await supabase
    .from("qcm_subscriptions")
    .select("id")
    .eq("user_id", userId)
    .eq("status", "active")
    .gt("expires_at", nowIso)
    .limit(1);
  return (data?.length ?? 0) > 0;
}

/**
 * The faculty + year a user's active subscription unlocks. Returns the first
 * active, non-expired subscription's scope (we assume one for now).
 */
export async function getActiveSubscriptionScope(
  userId: string
): Promise<{ facultyId: string; yearId: string } | null> {
  const supabase = await createClient();
  const nowIso = new Date().toISOString();
  const { data } = await supabase
    .from("qcm_subscriptions")
    .select("faculty_id, year_id, expires_at, created_at")
    .eq("user_id", userId)
    .eq("status", "active")
    .gt("expires_at", nowIso)
    .order("created_at", { ascending: false })
    .limit(1);
  const row = (data?.[0] ?? null) as unknown as
    | { faculty_id: string; year_id: string }
    | null;
  if (!row) return null;
  return { facultyId: row.faculty_id, yearId: row.year_id };
}
