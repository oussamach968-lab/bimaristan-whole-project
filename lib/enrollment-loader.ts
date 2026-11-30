import { createClient } from "@/lib/supabase/server";
import { filesFor, lastAttempts, quizForStudents } from "@/lib/lesson-materials";
import { signBunnyEmbed } from "@/lib/bunny";

/** Is this student enrolled (active, not expired) in the course? */
export async function isEnrolled(userId: string, courseId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("enrollments")
    .select("id, expires_at")
    .eq("student_id", userId)
    .eq("course_id", courseId)
    .eq("status", "active")
    .limit(1);
  if (!data?.length) return false;
  const row = data[0] as unknown as { id: string; expires_at: string | null };
  // null = lifetime; otherwise check it hasn't expired.
  if (!row.expires_at) return true;
  return new Date(row.expires_at) > new Date();
}

export type PlayerLesson = {
  id: string;
  title: string;
  contentType: string;
  contentUrl: string | null;
  isFreePreview: boolean;
  locked: boolean; // true when the user can't view it
  videoUrl: string | null;
  body: string | null;
  files: { id: string; name: string; sizeBytes: number | null }[];
  quiz: { id: string; question: string; options: string[] }[];
  lastQuiz: { score: number; total: number } | null;
  /** What the lesson holds (shown in the list even when locked). */
  has: { video: boolean; text: boolean; files: number; quiz: number };
};

export type PlayerSection = {
  id: string;
  title: string;
  lessons: PlayerLesson[];
};

/**
 * Course content for the player. Free-preview lessons are always unlocked;
 * the rest are unlocked only when `enrolled` is true. Locked lessons have their
 * content_url stripped so it never reaches an unentitled client.
 */
export async function getCoursePlayer(
  courseId: string,
  enrolled: boolean,
  userId?: string
): Promise<{ title: string; sections: PlayerSection[] } | null> {
  const supabase = await createClient();

  const { data: course } = await supabase
    .from("courses")
    .select("id, title")
    .eq("id", courseId)
    .maybeSingle();
  const c = course as unknown as { id: string; title: string } | null;
  if (!c) return null;

  const { data: secRows } = await supabase
    .from("course_sections")
    .select("id, title, sort_order, course_lessons(id, title, content_type, content_url, is_free_preview, sort_order, video_url, body)")
    .eq("course_id", courseId)
    .order("sort_order", { ascending: true });

  const rawSections = ((secRows ?? []) as unknown as {
    id: string;
    title: string;
    course_lessons: {
      id: string;
      title: string;
      content_type: string;
      content_url: string | null;
      is_free_preview: boolean;
      sort_order: number | null;
      video_url: string | null;
      body: string | null;
    }[];
  }[]);

  // Files and quiz live in tables only the server reads; load them for every lesson
  // (counts for the list) and send the content of unlocked lessons only.
  const allIds = rawSections.flatMap((s) => (s.course_lessons ?? []).map((l) => l.id));
  const openIds = rawSections.flatMap((s) =>
    (s.course_lessons ?? []).filter((l) => enrolled || l.is_free_preview).map((l) => l.id)
  );
  const [files, quiz, attempts] = await Promise.all([
    filesFor(allIds),
    quizForStudents(allIds),
    userId ? lastAttempts(userId, openIds) : Promise.resolve(new Map<string, { score: number; total: number }>()),
  ]);
  const open = new Set(openIds);

  const sections = rawSections.map((s) => ({
    id: s.id,
    title: s.title,
    lessons: [...(s.course_lessons ?? [])]
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((l) => {
        const locked = !enrolled && !l.is_free_preview;
        return {
          id: l.id,
          title: l.title,
          contentType: l.content_type,
          contentUrl: locked ? null : l.content_url, // strip locked content
          isFreePreview: l.is_free_preview,
          locked,
          // Bunny links are signed here (expire after a few hours) for students allowed to watch.
          videoUrl: locked || !l.video_url ? null : signBunnyEmbed(l.video_url),
          body: locked ? null : l.body ?? null,
          files: open.has(l.id) ? (files.get(l.id) ?? []).map((f) => ({ id: f.id, name: f.name, sizeBytes: f.sizeBytes })) : [],
          quiz: open.has(l.id) ? quiz.get(l.id) ?? [] : [],
          lastQuiz: attempts.get(l.id) ?? null,
          has: {
            video: !!l.video_url,
            text: !!l.body?.trim(),
            files: files.get(l.id)?.length ?? 0,
            quiz: quiz.get(l.id)?.length ?? 0,
          },
        };
      }),
  }));

  return { title: c.title, sections };
}
