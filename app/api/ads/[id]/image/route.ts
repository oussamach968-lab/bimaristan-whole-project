import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/server";
import { UUID_RE, adminDb } from "@/lib/manual-payments";

/** An ad's picture (?m=1 for the phone picture when there is one). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) return new NextResponse(null, { status: 404 });
  const mobile = new URL(req.url).searchParams.get("m") === "1";
  const { data } = await adminDb().from("ads").select("image_path, image_mobile_path").eq("id", id).maybeSingle();
  const row = data as { image_path: string | null; image_mobile_path: string | null } | null;
  const path = (mobile && row?.image_mobile_path) || row?.image_path;
  if (!path) return new NextResponse(null, { status: 404 });
  const { data: blob } = await createAdminClient().storage.from("ad-images").download(path);
  if (!blob) return new NextResponse(null, { status: 404 });
  const type = path.endsWith(".png") ? "image/png" : path.endsWith(".webp") ? "image/webp" : path.endsWith(".gif") ? "image/gif" : "image/jpeg";
  // the file name changes on every new upload, so it can be cached for long
  return new NextResponse(blob, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=604800, immutable" } });
}
