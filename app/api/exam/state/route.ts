import { NextResponse } from "next/server";

import { NO_STORE, bad, callExamRpc, isUuid } from "@/lib/exam-api";

export const dynamic = "force-dynamic";

/**
 * Lightweight re-sync used by the exam screen when the tab wakes up or the
 * connection returns: the server's remaining time and whether the attempt is over.
 */
export async function GET(req: Request) {
  const attemptId = new URL(req.url).searchParams.get("attemptId");
  if (!isUuid(attemptId)) return bad();
  const res = await callExamRpc("exam_attempt_state", { p_attempt: attemptId });
  if (!res.ok) return res;
  const full = (await res.json()) as Record<string, unknown>;
  return NextResponse.json(
    {
      status: full.status,
      attemptStatus: full.attempt_status ?? null,
      remainingSeconds: full.remaining_seconds ?? null,
    },
    { headers: NO_STORE }
  );
}
