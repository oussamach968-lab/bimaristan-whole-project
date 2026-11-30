"use server";

import { cookies } from "next/headers";

import { requireUser } from "@/lib/supabase/auth";
import { REF_COOKIE, ambassadorByCode, normalizeCode, setAttribution } from "@/lib/ambassadors";

/** Check a code typed in the "Ambassador code" box. */
export async function previewAmbassadorCode(code: string): Promise<{ ok: true; name: string; code: string } | { ok: false; error: string }> {
  const me = await requireUser();
  const a = await ambassadorByCode(code);
  if (!a) return { ok: false, error: "This ambassador code doesn't exist." };
  if (a.user_id === me.id) return { ok: false, error: "You can't use your own ambassador code." };
  return { ok: true, name: a.name, code: a.code };
}

/**
 * Right before paying: remember which ambassador the student supports.
 * A typed code (6%) wins over the link they came from (8%). No code and no link: nothing.
 * Never blocks the payment, except a typed code that doesn't exist.
 */
export async function supportAmbassador(code: string | null): Promise<{ ok: true } | { ok: false; error: string }> {
  const me = await requireUser();
  const typed = normalizeCode(code);
  if (typed) {
    const r = await setAttribution(me.id, typed, "code");
    return r.ok ? { ok: true } : r;
  }
  const fromLink = (await cookies()).get(REF_COOKIE)?.value;
  if (fromLink) await setAttribution(me.id, fromLink, "link").catch(() => null);
  return { ok: true };
}
