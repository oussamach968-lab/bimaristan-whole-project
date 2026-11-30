"use server";

import { createClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";
import { gradeQuestion } from "@/lib/qcm-grading";

export type SubmitPayload = {
  moduleId: string;
  // questionId -> array of selected option ids
  selections: Record<string, string[]>;
};

export type SubmitResult =
  | {
      ok: true;
      attemptId: string;
      score: number;
      /** Fully correct questions. */
      correctCount: number;
      /** Only right options picked, but not all of them. */
      partialCount: number;
      /** At least one wrong option picked. */
      wrongCount: number;
      /** Nothing picked. */
      unansweredCount: number;
      total: number;
    }
  | { ok: false; error: string };

/**
 * Grade and persist a QCM attempt.
 *
 * Security: correctness is recomputed SERVER-SIDE from qcm_options.is_correct —
 * the client never sends which answers are right, so the score can't be forged.
 *
 * Scoring (see lib/qcm-grading.ts):
 *   fully correct = 1 · partial (right picks only, not all) = right picked / right options
 *   any wrong option picked = 0 for the whole question · nothing picked = 0
 *   final score = average across questions * 100
 */
export async function submitAttempt(
  payload: SubmitPayload
): Promise<SubmitResult> {
  const user = await getAppUser();
  if (!user) return { ok: false, error: "You must be signed in." };

  const supabase = await createClient();
  const { moduleId, selections } = payload;
  const questionIds = Object.keys(selections);
  if (questionIds.length === 0)
    return { ok: false, error: "No answers submitted." };

  // 1. Pull the correct options for these questions (server-side truth).
  const { data: optionRows, error: optErr } = await supabase
    .from("qcm_options")
    .select("id, question_id, is_correct")
    .in("question_id", questionIds);

  if (optErr) return { ok: false, error: optErr.message };

  // 1b. Derive the REAL module_id from the questions themselves. The caller's
  // `moduleId` may actually be a lesson id (wizard flow), which would violate
  // the qcm_attempts.module_id FK. Every question has a valid module_id, so we
  // use the most common one across the submitted questions.
  let realModuleId = moduleId;
  {
    const { data: qRows } = await supabase
      .from("qcm_questions")
      .select("module_id")
      .in("id", questionIds);
    const counts = new Map<string, number>();
    for (const r of (qRows ?? []) as unknown as { module_id: string }[]) {
      if (r.module_id) counts.set(r.module_id, (counts.get(r.module_id) ?? 0) + 1);
    }
    let best = 0;
    for (const [mid, n] of counts) {
      if (n > best) {
        best = n;
        realModuleId = mid;
      }
    }
  }

  const opts = (optionRows ?? []) as unknown as {
    id: string;
    question_id: string;
    is_correct: boolean;
  }[];

  // group correct option ids by question
  const correctByQuestion = new Map<string, Set<string>>();
  for (const o of opts) {
    if (!correctByQuestion.has(o.question_id))
      correctByQuestion.set(o.question_id, new Set());
    if (o.is_correct) correctByQuestion.get(o.question_id)!.add(o.id);
  }

  // 2. Score each question: fully / partially / wrong / unanswered.
  let totalFraction = 0;
  let fullyCorrect = 0;
  let partial = 0;
  let wrong = 0;
  let unanswered = 0;
  const answerRows: { question_id: string; is_correct: boolean }[] = [];

  for (const qid of questionIds) {
    const picked = new Set(selections[qid] ?? []);
    const correct = correctByQuestion.get(qid) ?? new Set<string>();
    const g = gradeQuestion(correct, picked);

    totalFraction += g.fraction;
    if (g.kind === "full") fullyCorrect++;
    else if (g.kind === "partial") partial++;
    else if (g.kind === "wrong") wrong++;
    else unanswered++;
    // is_correct stays "fully correct" only (analytics and the leaderboard rely on that).
    answerRows.push({ question_id: qid, is_correct: g.kind === "full" });
  }

  const score = Math.round((totalFraction / questionIds.length) * 100);
  const now = new Date().toISOString();

  // The attempt tables aren't in the minimal generated types; use an untyped
  // view of the client for these writes.
  const db = supabase as unknown as {
    from: (t: string) => {
      insert: (v: unknown) => {
        select: (c: string) => { single: <T>() => Promise<{ data: T | null; error: { message: string } | null }> };
      } & Promise<{ error: { message: string } | null }>;
    };
  };

  // 3. Create the attempt row.
  const { data: attempt, error: attErr } = await db
    .from("qcm_attempts")
    .insert({
      user_id: user.id,
      module_id: realModuleId,
      status: "submitted",
      question_count: questionIds.length,
      score,
      started_at: now,
      submitted_at: now,
    })
    .select("id")
    .single<{ id: string }>();

  if (attErr || !attempt)
    return { ok: false, error: attErr?.message ?? "Could not save attempt." };

  const attemptId = attempt.id;

  // 4. Persist per-question answers. If saving fails we must NOT report
  //    success: an attempt without answers would silently count for nothing
  //    (stats, mistakes, leaderboard). Undo the attempt and let the student retry.
  const saveFailed = async (message: string): Promise<SubmitResult> => {
    const cleanup = supabase as unknown as {
      from: (t: string) => {
        delete: () => { eq: (k: string, v: string) => Promise<unknown> };
      };
    };
    try {
      await cleanup.from("qcm_attempt_selected_options").delete().eq("attempt_id", attemptId);
      await cleanup.from("qcm_attempt_answers").delete().eq("attempt_id", attemptId);
      await cleanup.from("qcm_attempts").delete().eq("id", attemptId);
    } catch {
      /* best effort — the error below is still returned */
    }
    console.error("submitAttempt: could not save answers:", message);
    return {
      ok: false,
      error: "We couldn't save your answers. Nothing was lost on your screen — please try again.",
    };
  };

  if (answerRows.length) {
    const { error: ansErr } = await db.from("qcm_attempt_answers").insert(
      answerRows.map((a) => ({
        attempt_id: attemptId,
        question_id: a.question_id,
        is_correct: a.is_correct,
        answered_at: now,
      }))
    );
    if (ansErr) return saveFailed(ansErr.message);
  }

  // 5. Persist every selected option (one row per pick) — supports multi-select.
  const selectedRows: { attempt_id: string; question_id: string; option_id: string }[] =
    [];
  for (const qid of questionIds) {
    for (const oid of selections[qid] ?? []) {
      selectedRows.push({ attempt_id: attemptId, question_id: qid, option_id: oid });
    }
  }
  if (selectedRows.length) {
    const { error: selErr } = await db.from("qcm_attempt_selected_options").insert(selectedRows);
    if (selErr) return saveFailed(selErr.message);
  }

  return {
    ok: true,
    attemptId,
    score,
    correctCount: fullyCorrect,
    partialCount: partial,
    wrongCount: wrong,
    unansweredCount: unanswered,
    total: questionIds.length,
  };
}
