import { NextResponse } from "next/server";

import { UUID_RE } from "@/lib/manual-payments";
import { countAd } from "@/lib/ads";

/** Count one view (sent once the banner is really on screen). */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (UUID_RE.test(id)) await countAd(id, "view").catch(() => null);
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
