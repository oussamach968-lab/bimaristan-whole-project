import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { UUID_RE, adminDb } from "@/lib/manual-payments";
import { canEditLesson, filesFor, lessonRef, quizForEditor } from "@/lib/lesson-materials";
import { LessonEditor } from "./lesson-editor";

export const metadata: Metadata = { title: "Edit lesson — Bimaristan" };
export const dynamic = "force-dynamic";

export default async function LessonEditPage({ params }: { params: Promise<{ courseId: string; lessonId: string }> }) {
  const me = await requireRole(["instructor", "admin", "super_admin"]);
  const { courseId, lessonId } = await params;
  if (!UUID_RE.test(courseId) || !UUID_RE.test(lessonId)) notFound();
  const ref = await lessonRef(lessonId);
  if (!ref || ref.courseId !== courseId || !canEditLesson(me, ref)) notFound();

  const db = adminDb();
  const [{ data: l }, { data: c }, files, quiz] = await Promise.all([
    db.from("course_lessons").select("title, video_url, body, is_free_preview").eq("id", lessonId).maybeSingle(),
    db.from("courses").select("title").eq("id", courseId).maybeSingle(),
    filesFor([lessonId]),
    quizForEditor(lessonId),
  ]);
  const lesson = l as { title: string; video_url: string | null; body: string | null; is_free_preview: boolean | null } | null;
  if (!lesson) notFound();

  return (
    <DashboardShell title={lesson.title} subtitle={`${(c as { title: string } | null)?.title ?? "Course"} · Edit lesson`}>
      <div className="mx-auto max-w-3xl">
        <Link
          href={`/dashboard/instructor/courses/${courseId}/curriculum`}
          className="mb-6 inline-flex items-center gap-1 text-sm font-medium text-qcm-blue"
        >
          <ArrowLeft className="size-4" /> Back to curriculum
        </Link>
        <LessonEditor
          lessonId={lessonId}
          previewHref={ref.courseSlug ? `/dashboard/courses/${ref.courseSlug}/learn?lesson=${lessonId}` : null}
          initial={{
            title: lesson.title,
            videoUrl: lesson.video_url ?? "",
            body: lesson.body ?? "",
            isFreePreview: !!lesson.is_free_preview,
          }}
          files={files.get(lessonId) ?? []}
          quiz={quiz}
        />
      </div>
    </DashboardShell>
  );
}
