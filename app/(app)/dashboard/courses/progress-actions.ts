"use server";

import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/supabase/auth";
import { isUuid } from "@/lib/academic-types";
import { looseClient } from "@/lib/loose-db";
import { percentOf } from "@/lib/course-progress";

type LessonResult =
  | { ok: true; courseId: string; completed: number; total: number; percent: number }
  | { ok: false; error: string };

function refresh() {
  revalidatePath("/dashboard/courses");
  revalidatePath("/dashboard");
}

/** Mark a lesson completed (or not). The database checks the student is enrolled in the course. */
export async function setLessonComplete(lessonId: string, done: boolean): Promise<LessonResult> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in." };
  if (!isUuid(lessonId)) return { ok: false, error: "Lesson not found." };

  const db = await looseClient();
  const { data, error } = await db.rpc("course_mark_lesson", { p_lesson: lessonId, p_done: !!done });
  if (error) {
    const m = error.message ?? "";
    if (m.includes("not_enrolled")) return { ok: false, error: "Enroll in this course to track your progress." };
    if (m.includes("lesson_not_found")) return { ok: false, error: "This lesson no longer exists." };
    return { ok: false, error: "Could not save your progress. Please try again." };
  }
  const r = (data ?? {}) as { course_id?: string; completed?: number | string; total?: number | string };
  const completed = Number(r.completed) || 0;
  const total = Number(r.total) || 0;
  refresh();
  return { ok: true, courseId: String(r.course_id ?? ""), completed, total, percent: percentOf(completed, total) };
}

/** Add or remove a course from the student's favorites (only courses they are enrolled in). */
export async function setCourseFavorite(courseId: string, favorite: boolean): Promise<{ ok: true } | { ok: false; error: string }> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in." };
  if (!isUuid(courseId)) return { ok: false, error: "Course not found." };

  const db = await looseClient();
  if (favorite) {
    const { error } = await db.from("course_favorites").insert({ user_id: me.id, course_id: courseId });
    // Already a favorite (double click): fine.
    if (error && !/duplicate|unique/i.test(error.message)) {
      return { ok: false, error: "You can favorite only the courses you are enrolled in." };
    }
  } else {
    const { error } = await db.from("course_favorites").delete().eq("user_id", me.id).eq("course_id", courseId);
    if (error) return { ok: false, error: "Could not update your favorites." };
  }
  revalidatePath("/dashboard/courses");
  return { ok: true };
}
