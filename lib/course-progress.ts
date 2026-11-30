import { looseClient } from "@/lib/loose-db";

/** Real progress of one enrolled course (from course_progress_summary, SQL 0041). */
export type CourseProgress = {
  courseId: string;
  total: number;
  completed: number;
  /** Whole number 0-100. */
  percent: number;
  isComplete: boolean;
  lastActivity: string | null;
  nextLessonId: string | null;
  nextLessonTitle: string | null;
  favorite: boolean;
};

type Row = {
  course_id: string;
  total_lessons: number | string;
  completed_lessons: number | string;
  last_activity: string | null;
  next_lesson_id: string | null;
  next_lesson_title: string | null;
  is_favorite: boolean;
};

export function percentOf(completed: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((100 * completed) / total)));
}

/**
 * Progress of every course the student is actively enrolled in, by course id.
 * Returns an empty map when the function is not installed yet (SQL 0041 not run)
 * so the pages keep working with 0% instead of failing.
 */
export async function getProgressByCourse(): Promise<Map<string, CourseProgress>> {
  const map = new Map<string, CourseProgress>();
  const db = await looseClient();
  const { data, error } = await db.rpc("course_progress_summary");
  if (error || !Array.isArray(data)) return map;
  for (const r of data as Row[]) {
    const total = Number(r.total_lessons) || 0;
    const completed = Math.min(Number(r.completed_lessons) || 0, total);
    map.set(r.course_id, {
      courseId: r.course_id,
      total,
      completed,
      percent: percentOf(completed, total),
      isComplete: total > 0 && completed >= total,
      lastActivity: r.last_activity,
      nextLessonId: r.next_lesson_id,
      nextLessonTitle: r.next_lesson_title,
      favorite: !!r.is_favorite,
    });
  }
  return map;
}

/** Ids of the lessons the signed-in student has completed in one course. */
export async function getCompletedLessonIds(courseId: string): Promise<string[]> {
  const db = await looseClient();
  const { data, error } = await db.from("course_lesson_progress").select("lesson_id").eq("course_id", courseId);
  if (error || !Array.isArray(data)) return [];
  return (data as { lesson_id: string }[]).map((r) => r.lesson_id);
}
