import { NextResponse } from "next/server";

import { liveAds, type AdPlacement } from "@/lib/ads";
import { adRotateSeconds } from "@/lib/b2b-db";

/** The running ads for a place (?p=dashboard | exam_calculator), in a random order, + loop seconds. */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams.get("p");
  if (p !== "dashboard" && p !== "exam_calculator") return NextResponse.json({ ads: [], seconds: 6 });
  const [ads, seconds] = await Promise.all([liveAds(p as AdPlacement), adRotateSeconds()]);
  return NextResponse.json({ ads, seconds }, { headers: { "Cache-Control": "no-store" } });
}
