import { NextResponse } from "next/server";

import { getAppUser } from "@/lib/supabase/auth";
import { UUID_RE } from "@/lib/manual-payments";
import { chapterAccess } from "@/lib/books";
import { pdfRangeResponse } from "@/lib/pdf-range";

export const maxDuration = 60;

/** Read a chapter page by page (same access rules as /books/chapter-file). Nothing is saved. */
export async function GET(request: Request, { params }: { params: Promise<{ chapterId: string }> }) {
  const { chapterId } = await params;
  const me = await getAppUser();
  if (!me) return new NextResponse("Please sign in.", { status: 401 });
  if (!UUID_RE.test(chapterId)) return new NextResponse("File not found.", { status: 404 });
  const a = await chapterAccess(me, chapterId);
  if (!a) return new NextResponse("File not found.", { status: 404 });
  if (!a.allowed) return new NextResponse("Buy this book to read this chapter.", { status: 403 });
  if (!a.chapter.storage_path) return new NextResponse("This chapter has no file yet.", { status: 404 });
  return pdfRangeResponse(request, "book-files", a.chapter.storage_path, `${a.chapter.id}.pdf`);
}
