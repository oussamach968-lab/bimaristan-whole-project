import { bad, callExamRpc, isUuid, readJson } from "@/lib/exam-api";

export const dynamic = "force-dynamic";

/** Autosave one answer. Body: { attemptId, questionId, optionIds: string[] } */
export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return bad();
  const { attemptId, questionId, optionIds } = body;
  if (!isUuid(attemptId) || !isUuid(questionId) || !Array.isArray(optionIds)) return bad();
  if (optionIds.length > 20 || !optionIds.every(isUuid)) return bad();
  return callExamRpc("exam_save_answer", {
    p_attempt: attemptId,
    p_question: questionId,
    p_option_ids: optionIds,
  });
}
