import { bad, callExamRpc, isUuid, readJson } from "@/lib/exam-api";

export const dynamic = "force-dynamic";

/** Hand in the exam. Safe to call twice. Body: { attemptId } */
export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body || !isUuid(body.attemptId)) return bad();
  return callExamRpc("exam_submit", { p_attempt: body.attemptId });
}
