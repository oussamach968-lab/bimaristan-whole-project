import { NextResponse, type NextRequest } from "next/server";

import { UUID_RE } from "@/lib/manual-payments";
import { MAX_LESSONS_PER_REQUEST, offlineCatalog, offlineQuestions, offlineScope } from "@/lib/qcm-offline";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };

/** What I may keep offline (and until when). 403 = no active subscription: delete everything. */
export async function GET() {
  const s = await offlineScope();
  if (!s.ok) return NextResponse.json({ ok: false, error: s.error }, { status: s.status, headers: noStore });
  const units = await offlineCatalog(s.scope);
  return NextResponse.json({ ok: true, validUntil: s.scope.validUntil, units }, { headers: noStore });
}

/** The questions of some lessons, to keep on the phone: { lessonIds: [...] } */
export async function POST(req: NextRequest) {
  const s = await offlineScope();
  if (!s.ok) return NextResponse.json({ ok: false, error: s.error }, { status: s.status, headers: noStore });
  const b = (await req.json().catch(() => ({}))) as { lessonIds?: unknown };
  const ids = Array.isArray(b.lessonIds) ? b.lessonIds.map(String).filter((x) => UUID_RE.test(x)) : [];
  if (ids.length === 0 || ids.length > MAX_LESSONS_PER_REQUEST) return NextResponse.json({ ok: false, error: "Choose the lessons to download." }, { status: 400, headers: noStore });
  const r = await offlineQuestions(s.scope, ids);
  if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 403, headers: noStore });
  return NextResponse.json({ ok: true, validUntil: s.scope.validUntil, questions: r.questions }, { headers: noStore });
}
