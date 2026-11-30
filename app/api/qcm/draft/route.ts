import { NextResponse, type NextRequest } from "next/server";

import { getAppUser } from "@/lib/supabase/auth";
import { UUID_RE, adminDb } from "@/lib/manual-payments";

export const dynamic = "force-dynamic";

const ids = (v: unknown, max: number): string[] =>
  Array.isArray(v) ? (v.filter((x) => typeof x === "string" && UUID_RE.test(x)) as string[]).slice(0, max) : [];

const idMap = (v: unknown, keys: Set<string>): Record<string, string[]> => {
  const out: Record<string, string[]> = {};
  if (!v || typeof v !== "object") return out;
  for (const [k, list] of Object.entries(v as Record<string, unknown>)) {
    if (keys.has(k)) {
      const l = ids(list, 10);
      if (l.length) out[k] = l;
    }
  }
  return out;
};

const num = (v: unknown, max: number): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : 0;
};

/**
 * Save the student's unfinished MCQ session (one per student; the newest wins).
 * Sent by the session screen while the student answers, and when the page is closed.
 */
export async function POST(req: NextRequest) {
  const me = await getAppUser();
  if (!me) return NextResponse.json({ ok: false }, { status: 401 });
  const raw = await req.text();
  if (raw.length > 300_000) return NextResponse.json({ ok: false, error: "too big" }, { status: 413 });
  let b: Record<string, unknown>;
  try {
    b = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const questionIds = ids(b.questionIds, 400);
  if (questionIds.length === 0) return NextResponse.json({ ok: false }, { status: 400 });
  const keys = new Set(questionIds);
  const s = (b.state ?? {}) as Record<string, unknown>;
  const state = {
    currentId: typeof s.currentId === "string" && keys.has(s.currentId) ? s.currentId : questionIds[0],
    picks: idMap(s.picks, keys),
    checked: ids(s.checked, 400).filter((x) => keys.has(x)),
    marked: ids(s.marked, 400).filter((x) => keys.has(x)),
    skipped: ids(s.skipped, 400).filter((x) => keys.has(x)),
    crossed: idMap(s.crossed, keys),
    elapsed: num(s.elapsed, 60 * 60 * 24),
    remaining: s.remaining === null || s.remaining === undefined ? null : num(s.remaining, 60 * 60 * 24),
    started: !!s.started,
    chosenMin: s.chosenMin === null || s.chosenMin === undefined ? null : num(s.chosenMin, 60 * 24),
  };
  const answered = Object.keys(state.picks).length;
  if (answered === 0 && !state.started) return NextResponse.json({ ok: true, skipped: true });

  const { error } = await adminDb()
    .from("qcm_session_drafts")
    .upsert(
      {
        user_id: me.id,
        title: String(b.title ?? "Practice session").slice(0, 120) || "Practice session",
        query: String(b.query ?? "").slice(0, 2000),
        mode: b.mode === "basic" ? "basic" : "exam",
        question_ids: questionIds,
        state,
        answered,
        total: questionIds.length,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );
  if (error) return NextResponse.json({ ok: false }, { status: 500 });
  return NextResponse.json({ ok: true });
}

/** Forget the unfinished session (after submitting, or when the student discards it). */
export async function DELETE() {
  const me = await getAppUser();
  if (!me) return NextResponse.json({ ok: false }, { status: 401 });
  await adminDb().from("qcm_session_drafts").delete().eq("user_id", me.id);
  return NextResponse.json({ ok: true });
}
