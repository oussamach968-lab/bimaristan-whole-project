import { NextResponse, type NextRequest } from "next/server";
import { randomBytes } from "crypto";

import { getAppUser } from "@/lib/supabase/auth";
import { UUID_RE, adminDb } from "@/lib/manual-payments";
import { OFFLINE_DAYS, chapterAccess } from "@/lib/books";

export const dynamic = "force-dynamic";

/**
 * Offline reading. A chapter saved on the phone is kept encrypted inside the app;
 * this gives the key to unlock it, and says until when it may be read offline
 * (OFFLINE_DAYS, never past the end of the student's plan). The app calls it again
 * whenever it is online; when access is gone it answers 403 and the app deletes the copy.
 */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ chapterId: string }> }) {
  const { chapterId } = await params;
  const me = await getAppUser();
  if (!me) return NextResponse.json({ ok: false, revoked: false }, { status: 401 });
  if (!UUID_RE.test(chapterId)) return NextResponse.json({ ok: false, revoked: true }, { status: 404 });
  const a = await chapterAccess(me, chapterId);
  // only a bought book (not a free preview) can be kept offline
  if (!a || !a.allowed || !(a.access.full || a.access.editor)) return NextResponse.json({ ok: false, revoked: true }, { status: 403 });

  const db = adminDb();
  const { data } = await db.from("book_offline_keys").select("key_b64").eq("user_id", me.id).eq("chapter_id", chapterId).maybeSingle();
  let key = (data as { key_b64: string } | null)?.key_b64 ?? null;
  const now = new Date();
  if (!key) {
    key = randomBytes(32).toString("base64");
    await db.from("book_offline_keys").upsert({ user_id: me.id, chapter_id: chapterId, key_b64: key, last_checked_at: now.toISOString() }, { onConflict: "user_id,chapter_id" });
  } else {
    await db.from("book_offline_keys").update({ last_checked_at: now.toISOString() }).eq("user_id", me.id).eq("chapter_id", chapterId);
  }
  let until = now.getTime() + OFFLINE_DAYS * 86_400_000;
  if (a.access.expiresAt) until = Math.min(until, new Date(a.access.expiresAt).getTime());
  return NextResponse.json(
    {
      ok: true,
      key,
      validUntil: new Date(until).toISOString(),
      book: { id: a.book.id, title: a.book.title, author: a.book.author_name, slug: a.book.slug },
      chapter: { id: a.chapter.id, title: a.chapter.title },
      watermark: me.email ?? me.phone ?? null,
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
