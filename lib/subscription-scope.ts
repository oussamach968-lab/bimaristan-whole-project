import { createClient } from "@/lib/supabase/server";
import { resolveSummary } from "@/lib/academic-loader";

/**
 * Which QCM plans may this student buy?
 *
 * A student's academic profile points at a "group" (program year). Admins
 * link that group to QCM content (a faculty and a year). Plans are scoped to
 * exactly that faculty + year, so a Year 3 Sétif student only ever sees and
 * can only ever buy the Year 3 Sétif plans.
 *
 * Never throws. Any read problem becomes { state: "unknown" } and callers
 * fail CLOSED when money is involved (a retry costs nothing).
 */
export type PlanScope =
  | { state: "ok"; facultyId: string; yearId: string; label: string }
  | { state: "incomplete" } // profile not finished -> /onboarding
  | { state: "unlinked"; label: string } // group has no QCM content yet
  | { state: "unknown" };

type Row = Record<string, unknown>;

export async function getStudentPlanScope(userId: string): Promise<PlanScope> {
  try {
    const supabase = await createClient();

    const { data: prof, error: profErr } = await supabase
      .from("student_profiles")
      .select("program_id, program_year_id, academic_completed_at")
      .eq("user_id", userId)
      .maybeSingle();
    if (profErr) return { state: "unknown" };

    const p = prof as unknown as {
      program_id: string | null;
      program_year_id: string | null;
      academic_completed_at: string | null;
    } | null;
    if (!p || !p.academic_completed_at || !p.program_id || !p.program_year_id) {
      return { state: "incomplete" };
    }

    const [py, prog] = await Promise.all([
      supabase.from("program_years").select("id, qcm_year_id").eq("id", p.program_year_id).maybeSingle(),
      supabase.from("academic_programs").select("id, qcm_faculty_id").eq("id", p.program_id).maybeSingle(),
    ]);
    if (py.error || prog.error) return { state: "unknown" };

    const yearId = ((py.data as unknown as Row | null)?.qcm_year_id as string | null) ?? null;
    const facultyId = ((prog.data as unknown as Row | null)?.qcm_faculty_id as string | null) ?? null;

    const summary = await resolveSummary(p.program_id, p.program_year_id);
    const label = summary
      ? `${summary.disciplineName} · ${summary.universityName} · ${summary.yearLabel}`
      : "your year";

    if (!yearId || !facultyId) return { state: "unlinked", label };

    // Defensive: the content year must belong to the content faculty (the
    // catalog trigger guarantees it, but never sell a mismatched pair).
    const qy = await supabase.from("qcm_years").select("id, faculty_id").eq("id", yearId).maybeSingle();
    if (qy.error) return { state: "unknown" };
    if (!qy.data || (qy.data as unknown as Row).faculty_id !== facultyId) {
      return { state: "unlinked", label };
    }

    return { state: "ok", facultyId, yearId, label };
  } catch {
    return { state: "unknown" };
  }
}

/**
 * Server-side purchase guard shared by every path that creates a subscription.
 * Returns null when allowed, else a friendly message.
 * Only students are restricted; staff/admin may buy/test any plan.
 */
export async function planPurchaseError(
  user: { id: string; role: string },
  plan: { faculty_id: string; year_id: string }
): Promise<string | null> {
  if (user.role !== "student") return null;
  const scope = await getStudentPlanScope(user.id);
  switch (scope.state) {
    case "ok":
      return scope.facultyId === plan.faculty_id && scope.yearId === plan.year_id
        ? null
        : "That plan is not available for your year. Plans follow your academic profile (Settings).";
    case "incomplete":
      return "Please complete your academic profile before subscribing.";
    case "unlinked":
      return "Plans for your year aren't available yet.";
    default:
      return "We couldn't check your academic profile. Please try again.";
  }
}
