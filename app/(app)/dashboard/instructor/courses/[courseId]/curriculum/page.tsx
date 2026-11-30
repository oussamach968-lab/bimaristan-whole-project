import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole, getAppUser } from "@/lib/supabase/auth";
import { getCurriculum } from "@/lib/instructor-loader";
import { CurriculumBuilder, type LessonMaterials } from "./curriculum-builder";
import { adminDb } from "@/lib/manual-payments";

async function materialsOf(lessonIds: string[]): Promise<LessonMaterials> {
  const out: LessonMaterials = {};
  if (lessonIds.length === 0) return out;
  const db = adminDb();
  const [{ data: ls }, { data: fs }, { data: qs }] = await Promise.all([
    db.from("course_lessons").select("id, video_url, body").in("id", lessonIds),
    db.from("lesson_files").select("lesson_id").in("lesson_id", lessonIds),
    db.from("lesson_quiz_questions").select("lesson_id").in("lesson_id", lessonIds),
  ]);
  for (const l of (ls ?? []) as { id: string; video_url: string | null; body: string | null }[]) {
    out[l.id] = { video: !!l.video_url, text: !!l.body?.trim(), files: 0, quiz: 0 };
  }
  for (const f of (fs ?? []) as { lesson_id: string }[]) if (out[f.lesson_id]) out[f.lesson_id].files += 1;
  for (const q of (qs ?? []) as { lesson_id: string }[]) if (out[q.lesson_id]) out[q.lesson_id].quiz += 1;
  return out;
}

export const metadata: Metadata = { title: "Curriculum — Bimaristan" };

export default async function CurriculumPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  await requireRole(["instructor", "super_admin", "admin"]);
  const { courseId } = await params;
  const me = await getAppUser();
  const data = me ? await getCurriculum(me.id, courseId) : null;
  if (!data) notFound();
  const materials = await materialsOf(data.sections.flatMap((s) => s.lessons.map((l) => l.id)));

  return (
    <DashboardShell title={data.courseTitle} subtitle="Curriculum">
      <div className="mx-auto max-w-3xl">
        <Link
          href={`/dashboard/instructor/courses/${courseId}`}
          className="mb-6 inline-flex items-center gap-1 text-sm font-medium text-qcm-blue"
        >
          <ArrowLeft className="size-4" /> Back to course
        </Link>
        <CurriculumBuilder courseId={courseId} sections={data.sections} materials={materials} />
      </div>
    </DashboardShell>
  );
}
