import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";

import { createAdminClient } from "@/lib/supabase/server";

/** A question needs at least this many different students before we show a percentage. */
export const MIN_STUDENTS_FOR_STATS = 20;

export type QuestionSuccess = { pct: number; students: number };
export type QuestionSuccessMap = Record<string, QuestionSuccess>;

type Rpc = (
  fn: string,
  args?: Record<string, unknown>
) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function load(ids: string[]): Promise<QuestionSuccessMap> {
  const db = createAdminClient() as unknown as { rpc: Rpc };
  const { data, error } = await db.rpc("qcm_question_success", { p_ids: ids });
  // Throw on failure so a temporary problem is never remembered for 10 minutes.
  if (error || !Array.isArray(data)) throw new Error(error?.message ?? "no data");
  const out: QuestionSuccessMap = {};
  for (const r of data as { question_id: string; students: number; correct: number }[]) {
    const students = Number(r.students) || 0;
    if (students < MIN_STUDENTS_FOR_STATS) continue;
    out[r.question_id] = { pct: Math.round((100 * (Number(r.correct) || 0)) / students), students };
  }
  return out;
}

/**
 * "62% got this right" numbers for a set of questions. Shared for 10 minutes
 * between students (it is the same number for everyone), and only returned
 * for questions that enough students have answered.
 */
export async function getQuestionSuccess(rawIds: string[]): Promise<QuestionSuccessMap> {
  const ids = Array.from(new Set(rawIds.filter((x) => UUID.test(x)))).sort().slice(0, 300);
  if (ids.length === 0) return {};
  const key = createHash("sha1").update(ids.join(",")).digest("hex");
  try {
    return await unstable_cache(() => load(ids), ["qcm-question-success", key], { revalidate: 600 })();
  } catch {
    return {};
  }
}
