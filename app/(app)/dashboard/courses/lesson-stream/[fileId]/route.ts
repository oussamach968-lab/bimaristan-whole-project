import { NextResponse } from "next/server";

import { getAppUser } from "@/lib/supabase/auth";
import { UUID_RE, adminDb } from "@/lib/manual-payments";
import { canViewLesson, lessonRef } from "@/lib/lesson-materials";
import { pdfRangeResponse } from "@/lib/pdf-range";

export const maxDuration = 60;

/** Read a lesson PDF page by page (same access rules as /courses/lesson-file). Nothing is saved. */
export async function GET(request: Request, { params }: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await params;
  const me = await getAppUser();
  if (!me) return new NextResponse("Please sign in.", { status: 401 });
  if (!UUID_RE.test(fileId)) return new NextResponse("File not found.", { status: 404 });
  const { data } = await adminDb().from("lesson_files").select("lesson_id, name, storage_path, external_url").eq("id", fileId).maybeSingle();
  const f = data as { lesson_id: string; name: string; storage_path: string | null; external_url: string | null } | null;
  if (!f || !f.storage_path) return new NextResponse("File not found.", { status: 404 });
  const ref = await lessonRef(f.lesson_id);
  if (!ref || !(await canViewLesson(me, ref))) return new NextResponse("Enroll in this course to open its files.", { status: 403 });
  return pdfRangeResponse(request, "lesson-files", f.storage_path, f.name);
}
