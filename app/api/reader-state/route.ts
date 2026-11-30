import { NextResponse, type NextRequest } from "next/server";

import { getAppUser } from "@/lib/supabase/auth";
import { adminDb } from "@/lib/manual-payments";
import { canViewLesson, lessonRef } from "@/lib/lesson-materials";
import { chapterAccess } from "@/lib/books";
import type { AppUser } from "@/lib/supabase/types";

export const dynamic = "force-dynamic";

/** Bookmarks + the page where the student stopped, for a lesson PDF or a book chapter. */
const DOC_RE = /^(lesson|book):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

async function canRead(me: AppUser, doc: string): Promise<boolean> {
  const m = doc.match(DOC_RE);
  if (!m) return false;
  if (m[1] === "book") return !!(await chapterAccess(me, m[2]))?.allowed;
  const { data } = await adminDb().from("lesson_files").select("lesson_id").eq("id", m[2]).maybeSingle();
  const f = data as { lesson_id: string } | null;
  if (!f) return false;
  const ref = await lessonRef(f.lesson_id);
  return !!ref && (await canViewLesson(me, ref));
}

export async function GET(req: NextRequest) {
  const me = await getAppUser();
  const doc = (new URL(req.url).searchParams.get("doc") ?? "").toLowerCase();
  if (!me || !(await canRead(me, doc))) return NextResponse.json({ lastPage: 1, bookmarks: [] }, { status: me ? 403 : 401 });
  const { data } = await adminDb().from("reader_state").select("last_page, bookmarks").eq("user_id", me.id).eq("doc_key", doc).maybeSingle();
  const r = data as { last_page: number; bookmarks: number[] } | null;
  return NextResponse.json({ lastPage: r?.last_page ?? 1, bookmarks: r?.bookmarks ?? [] }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PUT(req: NextRequest) {
  const me = await getAppUser();
  const b = (await req.json().catch(() => ({}))) as { doc?: string; lastPage?: unknown; bookmarks?: unknown };
  const doc = String(b.doc ?? "").toLowerCase();
  if (!me || !(await canRead(me, doc))) return NextResponse.json({ ok: false }, { status: me ? 403 : 401 });
  const row: Record<string, unknown> = { user_id: me.id, doc_key: doc, updated_at: new Date().toISOString() };
  const page = Math.round(Number(b.lastPage));
  if (page >= 1 && page <= 5000) row.last_page = page;
  if (Array.isArray(b.bookmarks)) {
    row.bookmarks = Array.from(new Set(b.bookmarks.map((n) => Math.round(Number(n))).filter((n) => n >= 1 && n <= 5000))).sort((x, y) => x - y).slice(0, 300);
  }
  const { error } = await adminDb().from("reader_state").upsert(row, { onConflict: "user_id,doc_key" });
  return NextResponse.json({ ok: !error });
}
