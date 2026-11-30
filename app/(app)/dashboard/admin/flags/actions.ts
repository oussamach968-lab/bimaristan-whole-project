"use server";

import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

/** Number of questions with open reports. Always 0 for people who are not admins. */
export async function openFlagCount(): Promise<number> {
  const me = await getAppUser();
  if (!me || !["admin", "super_admin", "mod"].includes(me.role)) return 0;
  const supabase = await createClient();
  const { data, error } = await (supabase as unknown as { rpc: Rpc }).rpc("admin_flag_count");
  if (error) return 0;
  const n = Number(data);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export type ResolveResult = { ok: true } | { ok: false; error: string };

/** Close every open report on a question as "resolved" or "dismissed". */
export async function resolveFlags(questionId: string, status: string, note: string): Promise<ResolveResult> {
  const me = await getAppUser();
  if (!me || !["admin", "super_admin", "mod"].includes(me.role)) return { ok: false, error: "Not authorized." };
  if (!UUID.test(questionId)) return { ok: false, error: "Question not found." };
  if (status !== "resolved" && status !== "dismissed") return { ok: false, error: "Unknown action." };

  const supabase = await createClient();
  const { data, error } = await (supabase as unknown as { rpc: Rpc }).rpc("admin_resolve_question_flags", {
    p_question: questionId,
    p_status: status,
    p_note: String(note ?? "").slice(0, 501),
  });
  if (error) return { ok: false, error: "Something went wrong. Please try again." };
  const res = data as { ok?: boolean; error?: string } | null;
  if (!res?.ok) return { ok: false, error: res?.error ?? "Something went wrong." };
  revalidatePath("/dashboard/admin/flags");
  revalidatePath("/dashboard/admin");
  return { ok: true };
}
