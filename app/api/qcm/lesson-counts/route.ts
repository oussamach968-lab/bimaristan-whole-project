import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";
import { getActiveSubscriptionScope } from "@/lib/subscription-loader";
import { parseSessionFilter } from "@/lib/qcm-session-filter";

export const dynamic = "force-dynamic";

type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

/**
 * GET /api/qcm/lesson-counts?years=2024,2025&stype=regular
 * -> { counts: { [lessonId]: number } } for the signed-in student's own faculty + year.
 */
export async function GET(req: NextRequest) {
  const user = await getAppUser();
  if (!user) return NextResponse.json({ counts: {} }, { status: 401 });
  const staff = user.role === "super_admin" || user.role === "admin" || user.role === "mod";
  let yearId: string | null = null;
  if (!staff) {
    const scope = await getActiveSubscriptionScope(user.id);
    if (!scope) return NextResponse.json({ counts: {} }, { status: 403 });
    yearId = scope.yearId;
  }
  const sp = req.nextUrl.searchParams;
  const f = parseSessionFilter(sp.get("years"), sp.get("stype"));
  const supabase = await createClient();
  const { data, error } = await (supabase as unknown as { rpc: Rpc }).rpc("qcm_lesson_counts", {
    p_year_id: yearId,
    p_years: f.years.length ? f.years : null,
    p_session: f.type,
  });
  if (error || !Array.isArray(data)) return NextResponse.json({ counts: {} }, { status: 500 });
  const counts: Record<string, number> = {};
  for (const r of data as { lesson_id: string; n: number }[]) counts[r.lesson_id] = Number(r.n) || 0;
  return NextResponse.json({ counts }, { headers: { "Cache-Control": "no-store" } });
}
