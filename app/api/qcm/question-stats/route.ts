import { NextResponse, type NextRequest } from "next/server";

import { getAppUser } from "@/lib/supabase/auth";
import { getQuestionSuccess } from "@/lib/question-stats";

export const dynamic = "force-dynamic";

/** POST { ids: string[] } -> { stats: { [questionId]: { pct, students } } } (signed-in students only) */
export async function POST(req: NextRequest) {
  const user = await getAppUser();
  if (!user) return NextResponse.json({ stats: {} }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { ids?: unknown };
  const ids = Array.isArray(body.ids) ? body.ids.filter((x): x is string => typeof x === "string") : [];
  const stats = await getQuestionSuccess(ids);
  return NextResponse.json({ stats }, { headers: { "Cache-Control": "private, max-age=300" } });
}
