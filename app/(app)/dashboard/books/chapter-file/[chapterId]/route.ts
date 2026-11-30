import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";
import { UUID_RE } from "@/lib/manual-payments";
import { chapterAccess } from "@/lib/books";
import { stampedPdfResponse } from "@/lib/pdf-stamp";

export const maxDuration = 60;

/**
 * Opens one chapter of an ebook. Students (bought it, or a free preview chapter) get
 * their own copy with their email printed on every page, made now and sent directly
 * (not saved in storage). The author and admins get the original through a short-lived
 * private link.
 */
export async function GET(request: Request, { params }: { params: Promise<{ chapterId: string }> }) {
  const { chapterId } = await params;
  const me = await getAppUser();
  if (!me) return new NextResponse("Please sign in.", { status: 401 });
  if (!UUID_RE.test(chapterId)) return new NextResponse("File not found.", { status: 404 });
  const a = await chapterAccess(me, chapterId);
  if (!a) return new NextResponse("File not found.", { status: 404 });
  if (!a.allowed) return new NextResponse("Buy this book to read this chapter.", { status: 403 });
  if (!a.chapter.storage_path) return new NextResponse("This chapter has no file yet.", { status: 404 });

  if (!a.access.editor) {
    return stampedPdfResponse("book-files", a.chapter.storage_path, { id: me.id, email: me.email ?? null }, `${a.chapter.id}.pdf`);
  }
  const path = a.chapter.storage_path;
  const { data: signed, error } = await createAdminClient().storage.from("book-files").createSignedUrl(path, 60 * 30);
  if (error || !signed?.signedUrl) return new NextResponse("Could not open the file. Try again.", { status: 502 });
  const res = NextResponse.redirect(signed.signedUrl);
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
