import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { CoursePlayer } from "@/components/dashboard/courses/course-player";
import { requireUser } from "@/lib/supabase/auth";
import { getCourseBySlug } from "@/lib/courses-loader";
import { isEnrolled, getCoursePlayer } from "@/lib/enrollment-loader";
import { getCompletedLessonIds } from "@/lib/course-progress";
import { adminDb } from "@/lib/manual-payments";

import { T } from "@/components/i18n/lang-provider";
export const metadata: Metadata = { title: "Learning — Bimaristan" };

export default async function LearnPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ lesson?: string }>;
}) {
  const user = await requireUser();
  const { slug } = await params;
  const course = await getCourseBySlug(slug);
  if (!course) notFound();

  const enrolled = await isEnrolled(user.id, course.id);

  // Load the player with real enrollment status.
  // getCoursePlayer marks free-preview lessons as unlocked regardless of enrollment,
  // so non-enrolled students can watch previews; all other lessons stay locked.
  const { lesson: lessonParam } = await searchParams;
  // The course's instructor (or an admin) previewing: everything unlocked.
  let editor = user.role === "super_admin" || user.role === "admin";
  if (!editor && user.role === "instructor") {
    const { data: own } = await adminDb().from("courses").select("instructor_id").eq("id", course.id).maybeSingle();
    editor = (own as { instructor_id: string | null } | null)?.instructor_id === user.id;
  }
  const player = await getCoursePlayer(course.id, enrolled || editor, user.id);
  if (!player) notFound();

  // If the course has zero free previews AND the user isn't enrolled, send them
  // to the sales page instead of showing a fully-locked player with nothing to watch.
  if (!enrolled && !editor) {
    const hasAnyPreview = player.sections
      .flatMap((s) => s.lessons)
      .some((l) => l.isFreePreview);
    if (!hasAnyPreview) redirect(`/dashboard/courses/${slug}`);
  }

  const completedIds = enrolled ? await getCompletedLessonIds(course.id) : [];

  return (
    <DashboardShell title={course.title} subtitle="Learning">
      <Link
        href={`/dashboard/courses/${slug}`}
        className="mb-6 inline-flex items-center gap-1 text-sm font-medium text-qcm-blue"
      >
        <ArrowLeft className="size-4" /> <T>Course overview</T>
      </Link>
      <CoursePlayer
        title={player.title}
        sections={player.sections}
        completedIds={completedIds}
        canTrack={enrolled}
        initialLessonId={typeof lessonParam === "string" ? lessonParam : null}
        watermark={user.email || user.phone || null}
        canDownload={editor}
      />
    </DashboardShell>
  );
}
