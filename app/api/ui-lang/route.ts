import { NextResponse } from "next/server";
import { cookies } from "next/headers";

import { getAppUser } from "@/lib/supabase/auth";
import { getLang } from "@/lib/i18n/server";
import { LANG_COOKIE } from "@/lib/i18n/core";

export const dynamic = "force-dynamic";

/** Check page for the FR / EN switch: what this browser and this account say. No private data. */
export async function GET() {
  const jar = await cookies();
  const me = await getAppUser();
  const account = me ? ((me as { ui_lang?: unknown }).ui_lang ?? "missing (run 0061_ui_language.sql)") : "not signed in";
  return NextResponse.json(
    { check: "ui-lang v3", browser: jar.get(LANG_COOKIE)?.value ?? "not set", account, shown: await getLang() },
    { headers: { "Cache-Control": "no-store" } }
  );
}
