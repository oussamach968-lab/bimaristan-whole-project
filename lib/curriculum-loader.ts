import { createClient } from "@/lib/supabase/server";

export type CurriculumLesson = {
  id: string;
  title: string;
  contentType: string; // "text" | "pdf" | "video"
  contentUrl: string | null;
  isFreePreview: boolean;
  sortOrder: number;
};

export type CurriculumSection = {
  id: string;
  title: string;
  sortOrder: number;
  lessons: CurriculumLesson[];
};

/** Confirm the signed-in user owns this course (or is admin). Returns the
 *  course's basic info, or null if not found / not owned. */
export async function getOwnedCourseBrief(userId: string, courseId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("courses")
    .select("id, instructor_id, title, status")
    .eq("id", courseId)
    .maybeSingle();
  const c = data as unknown as {
    id: string;
    instructor_id: string;
    title: string;
    status: string;
  } | null;
  if (!c) return null;
  // ownership is also enforced by RLS on writes; this is a UI guard.
  if (c.instructor_id !== userId) return null;
  return { id: c.id, title: c.title, status: c.status };
}

/** Full curriculum (sections + their lessons) for a course. */
export async function getCurriculum(courseId: string): Promise<CurriculumSection[]> {
  const supabase = await createClient();

  const { data: sectionRows } = await supabase
    .from("course_sections")
    .select("id, title, sort_order")
    .eq("course_id", courseId)
    .order("sort_order", { ascending: true });

  const sections = (sectionRows ?? []) as unknown as {
    id: string;
    title: string;
    sort_order: number;
  }[];

  const out: CurriculumSection[] = [];
  for (const s of sections) {
    const { data: lessonRows } = await supabase
      .from("course_lessons")
      .select("id, title, content_type, content_url, is_free_preview, sort_order")
      .eq("section_id", s.id)
      .order("sort_order", { ascending: true });

    const lessons = ((lessonRows ?? []) as unknown as {
      id: string;
      title: string;
      content_type: string;
      content_url: string | null;
      is_free_preview: boolean;
      sort_order: number;
    }[]).map((l) => ({
      id: l.id,
      title: l.title,
      contentType: l.content_type,
      contentUrl: l.content_url,
      isFreePreview: l.is_free_preview,
      sortOrder: l.sort_order,
    }));

    out.push({ id: s.id, title: s.title, sortOrder: s.sort_order, lessons });
  }
  return out;
}
