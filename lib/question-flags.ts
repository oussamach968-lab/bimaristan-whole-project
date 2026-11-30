import { createClient } from "@/lib/supabase/server";
import type { FlagStatus, FlaggedQuestion } from "@/lib/question-flag-types";

export { editLinkFor } from "@/lib/question-flag-types";

type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

export async function getFlaggedQuestions(
  status: FlagStatus,
  limit: number,
  offset: number
): Promise<{ ok: true; total: number; items: FlaggedQuestion[] } | { ok: false; error: string }> {
  const supabase = await createClient();
  const { data, error } = await (supabase as unknown as { rpc: Rpc }).rpc("admin_flagged_questions", {
    p_status: status,
    p_limit: limit,
    p_offset: offset,
  });
  if (error) return { ok: false, error: error.message };
  const d = data as { total?: number; items?: FlaggedQuestion[] } | null;
  return { ok: true, total: Number(d?.total ?? 0), items: Array.isArray(d?.items) ? d!.items! : [] };
}
