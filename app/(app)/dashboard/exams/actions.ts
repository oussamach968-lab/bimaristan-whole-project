"use server";

import { isUuid } from "@/lib/leaderboard-types";
import { startExamRpc } from "@/lib/exam-loader";
import type { StartOutcome } from "@/lib/exam-types";
import { getAppUser } from "@/lib/supabase/auth";

/**
 * Start (or resume) an exam. The database does every check — eligibility,
 * window, attempts left, password (hashed, with lock-out) — and fixes the start
 * time and deadline with the SERVER clock. This wrapper only forwards.
 */
export async function startExam(examId: string, password: string | null): Promise<StartOutcome> {
  if (!isUuid(examId)) return { status: "not_found" };
  const me = await getAppUser();
  if (!me) return { status: "error" };
  const pw = typeof password === "string" ? password.slice(0, 100) : null;
  return startExamRpc(examId, pw);
}
