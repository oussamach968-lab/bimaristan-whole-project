import "server-only";
import { cookies } from "next/headers";

import { getAppUser } from "@/lib/supabase/auth";
import { DEFAULT_LANG, LANG_COOKIE, asLang, tf, translate, type Lang } from "./core";

/**
 * The interface language: the choice made on this browser (cookie), else the account's
 * saved choice (so a new phone or laptop starts in the right language), else French.
 */
export async function getLang(): Promise<Lang> {
  const jar = await cookies();
  const here = asLang(jar.get(LANG_COOKIE)?.value);
  if (here) return here;
  const me = await getAppUser();
  return asLang((me as { ui_lang?: unknown } | null)?.ui_lang) ?? DEFAULT_LANG;
}

/** For server pages: const t = await getT(); t("Dashboard"). */
export async function getT() {
  const lang = await getLang();
  const t = (s: string) => translate(lang, s);
  t.f = (s: string, vars: Record<string, string | number>) => tf(lang, s, vars);
  t.lang = lang;
  return t;
}
