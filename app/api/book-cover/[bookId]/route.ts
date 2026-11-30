import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/server";
import { UUID_RE, adminDb } from "@/lib/manual-payments";

/** A book's cover picture (covers are public on Explore, the file itself stays in private storage). */
export async function GET(_req: Request, { params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = await params;
  if (!UUID_RE.test(bookId)) return new NextResponse(null, { status: 404 });
  const { data } = await adminDb().from("books").select("cover_path").eq("id", bookId).maybeSingle();
  const path = (data as { cover_path: string | null } | null)?.cover_path;
  if (!path) return new NextResponse(null, { status: 404 });
  const { data: blob } = await createAdminClient().storage.from("book-covers").download(path);
  if (!blob) return new NextResponse(null, { status: 404 });
  const type = path.endsWith(".png") ? "image/png" : path.endsWith(".webp") ? "image/webp" : "image/jpeg";
  return new NextResponse(blob, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=86400, immutable" } });
}
