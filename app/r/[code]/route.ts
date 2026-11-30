import { NextResponse } from "next/server";

import { REF_COOKIE, ATTRIBUTION_DAYS, ambassadorByCode, normalizeCode } from "@/lib/ambassadors";

/** An ambassador's link: remember him for 30 days, then go to the MCQ subscription page. */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const a = await ambassadorByCode(code);
  const res = NextResponse.redirect(new URL(a ? "/dashboard/subscribe" : "/", req.url));
  if (a) {
    res.cookies.set(REF_COOKIE, normalizeCode(code), { path: "/", maxAge: ATTRIBUTION_DAYS * 86400, sameSite: "lax", httpOnly: true, secure: req.url.startsWith("https") });
  }
  res.headers.set("Cache-Control", "no-store");
  return res;
}
