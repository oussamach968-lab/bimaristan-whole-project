"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/supabase/auth";
import { adminDb } from "@/lib/manual-payments";
import { LANG_COOKIE, asLang } from "./core";

/** Switch the interface language. Saved on the account (and in the browser for signed-out pages). */
export async function setUiLang(value: string): Promise<{ ok: boolean }> {
  const lang = asLang(value);
  if (!lang) return { ok: false };
  const jar = await cookies();
  jar.set(LANG_COOKIE, lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  // also saved on the account, so other devices follow. If that save fails (for example
  // the 0061 SQL hasn't been run yet) the switch still works on this browser.
  const me = await getAppUser();
  if (me) {
    const { error } = await adminDb().from("users").update({ ui_lang: lang }).eq("id", me.id);
    if (error) console.error("[ui-lang] could not save on the account:", error.message);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
