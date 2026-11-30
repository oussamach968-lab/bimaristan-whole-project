import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";
import { UUID_RE, adminDb } from "@/lib/manual-payments";
import { canEditLesson, canViewLesson, lessonRef } from "@/lib/lesson-materials";
import { stampedPdfResponse } from "@/lib/pdf-stamp";

export const maxDuration = 60;

/**
 * Opens a lesson PDF. Checks the person may see the lesson (enrolled, free
 * preview, or the course's instructor / an admin), then sends them to a
 * short-lived private link.
 *   Students get their own copy with their email printed on every page, made now and
 *   sent directly (not saved in storage), and no download.
 *   The course's instructor and admins get the original (?download=1 downloads it).
 */
export async function GET(request: Request, { params }: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await params;
  const me = await getAppUser();
  if (!me) return NextResponse.redirect(new URL("/login", request.url));
  if (!UUID_RE.test(fileId)) return new NextResponse("File not found.", { status: 404 });

  const { data } = await adminDb()
    .from("lesson_files")
    .select("lesson_id, name, storage_path, external_url")
    .eq("id", fileId)
    .maybeSingle();
  const f = data as { lesson_id: string; name: string; storage_path: string | null; external_url: string | null } | null;
  if (!f) return new NextResponse("File not found.", { status: 404 });

  const ref = await lessonRef(f.lesson_id);
  if (!ref || !(await canViewLesson(me, ref))) {
    return new NextResponse("Enroll in this course to open its files.", { status: 403 });
  }

  if (f.external_url) return NextResponse.redirect(f.external_url);
  if (!f.storage_path) return new NextResponse("File not found.", { status: 404 });

  const editor = canEditLesson(me, ref);
  if (!editor) return stampedPdfResponse("lesson-files", f.storage_path, { id: me.id, email: me.email ?? null }, f.name);
  const path = f.storage_path;
  const download = editor && new URL(request.url).searchParams.get("download") === "1";
  const { data: signed, error } = await createAdminClient()
    .storage.from("lesson-files")
    .createSignedUrl(path, 60 * 30, download ? { download: f.name } : undefined);
  if (error || !signed?.signedUrl) return new NextResponse("Could not open the file. Try again.", { status: 502 });
  const res = NextResponse.redirect(signed.signedUrl);
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
