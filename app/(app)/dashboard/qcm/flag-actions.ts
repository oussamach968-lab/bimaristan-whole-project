"use server";

import { getAppUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { isFlagReason } from "@/lib/question-flag-types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ReportResult = { ok: true; updated: boolean } | { ok: false; error: string };

type Rpc = (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

/** A signed-in student reports a problem with a question. */
export async function reportQuestion(questionId: string, reason: string, message: string): Promise<ReportResult> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in." };
  if (!UUID.test(questionId)) return { ok: false, error: "Question not found." };
  if (!isFlagReason(reason)) return { ok: false, error: "Choose what is wrong with the question." };

  const supabase = await createClient();
  const { data, error } = await (supabase as unknown as { rpc: Rpc }).rpc("report_question", {
    p_question: questionId,
    p_reason: reason,
    p_message: String(message ?? "").slice(0, 1001),
  });
  if (error) {
    const m = error.message ?? "";
    if (/report_question|schema cache|does not exist/i.test(m)) {
      return { ok: false, error: "Reporting is not switched on yet. Please try again later." };
    }
    return { ok: false, error: "Something went wrong. Please try again." };
  }
  const res = data as { ok?: boolean; error?: string; updated?: boolean } | null;
  if (!res?.ok) return { ok: false, error: res?.error ?? "Something went wrong." };
  return { ok: true, updated: !!res.updated };
}
