import { NextResponse } from "next/server";

import { UUID_RE, adminDb } from "@/lib/manual-payments";
import { countAd } from "@/lib/ads";

/** Count the click, then send the visitor to the advertiser's link. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const home = new URL("/", req.url);
  if (!UUID_RE.test(id)) return NextResponse.redirect(home);
  const { data } = await adminDb().from("ads").select("link_url").eq("id", id).maybeSingle();
  const link = (data as { link_url: string } | null)?.link_url;
  if (!link || !/^https?:\/\//i.test(link)) return NextResponse.redirect(home);
  await countAd(id, "click").catch(() => null);
  return NextResponse.redirect(link, { status: 302, headers: { "Cache-Control": "no-store" } });
}
