import { adminDb } from "@/lib/manual-payments";
import { isEnrolled } from "@/lib/enrollment-loader";

/**
 * Lesson materials (video, text, PDF files, quiz). Server side only.
 * The tables are closed to the browser; every read/write goes through here
 * after an explicit access check.
 */

export const MAX_PDF_BYTES = 50 * 1024 * 1024;
export const MAX_QUIZ_QUESTIONS = 50;

export type LessonRef = {
  id: string;
  title: string;
  sectionId: string;
  courseId: string;
  courseSlug: string | null;
  instructorId: string | null;
  isFreePreview: boolean;
};

export async function lessonRef(lessonId: string): Promise<LessonRef | null> {
  const db = adminDb();
  const { data: l } = await db.from("course_lessons").select("id, title, section_id, is_free_preview").eq("id", lessonId).maybeSingle();
  const lesson = l as { id: string; title: string; section_id: string; is_free_preview: boolean | null } | null;
  if (!lesson) return null;
  const { data: s } = await db.from("course_sections").select("course_id").eq("id", lesson.section_id).maybeSingle();
  const courseId = (s as { course_id: string } | null)?.course_id;
  if (!courseId) return null;
  const { data: c } = await db.from("courses").select("instructor_id, slug").eq("id", courseId).maybeSingle();
  const course = c as { instructor_id: string | null; slug: string | null } | null;
  return {
    id: lesson.id,
    title: lesson.title,
    sectionId: lesson.section_id,
    courseId,
    courseSlug: course?.slug ?? null,
    instructorId: course?.instructor_id ?? null,
    isFreePreview: !!lesson.is_free_preview,
  };
}

type Me = { id: string; role: string };

/** The course's instructor, an admin or the super admin. */
export function canEditLesson(me: Me, ref: LessonRef): boolean {
  if (me.role === "super_admin" || me.role === "admin") return true;
  return me.role === "instructor" && ref.instructorId === me.id;
}

/** Editors, anyone on a free-preview lesson, or an enrolled student. */
export async function canViewLesson(me: Me, ref: LessonRef): Promise<boolean> {
  if (canEditLesson(me, ref)) return true;
  if (ref.isFreePreview) return true;
  return isEnrolled(me.id, ref.courseId);
}

/* --------------------------------- files ----------------------------------- */

export type LessonFile = { id: string; name: string; sizeBytes: number | null; isLink: boolean };

export async function filesFor(lessonIds: string[]): Promise<Map<string, LessonFile[]>> {
  const out = new Map<string, LessonFile[]>();
  if (lessonIds.length === 0) return out;
  for (let i = 0; i < lessonIds.length; i += 200) {
    const { data } = await adminDb()
      .from("lesson_files")
      .select("id, lesson_id, name, size_bytes, external_url, sort_order, created_at")
      .in("lesson_id", lessonIds.slice(i, i + 200))
      .order("sort_order", { ascending: true });
    for (const f of (data ?? []) as { id: string; lesson_id: string; name: string; size_bytes: number | null; external_url: string | null }[]) {
      const list = out.get(f.lesson_id) ?? [];
      list.push({ id: f.id, name: f.name, sizeBytes: f.size_bytes, isLink: !!f.external_url });
      out.set(f.lesson_id, list);
    }
  }
  return out;
}

/* ---------------------------------- quiz ----------------------------------- */

export type QuizQuestionFull = {
  id: string;
  question: string;
  options: string[];
  correct: number[];
  explanation: string | null;
  sortOrder: number;
};

/** What a student sees before answering: no correct answers, no explanations. */
export type QuizQuestionPublic = { id: string; question: string; options: string[] };

type QRow = { id: string; lesson_id: string; question: string; options: string[]; correct: number[]; explanation: string | null; sort_order: number };

async function quizRows(lessonIds: string[]): Promise<QRow[]> {
  const rows: QRow[] = [];
  for (let i = 0; i < lessonIds.length; i += 200) {
    const { data } = await adminDb()
      .from("lesson_quiz_questions")
      .select("id, lesson_id, question, options, correct, explanation, sort_order")
      .in("lesson_id", lessonIds.slice(i, i + 200))
      .order("sort_order", { ascending: true });
    rows.push(...((data ?? []) as QRow[]));
  }
  return rows;
}

export async function quizForEditor(lessonId: string): Promise<QuizQuestionFull[]> {
  return (await quizRows([lessonId])).map((r) => ({
    id: r.id,
    question: r.question,
    options: r.options,
    correct: r.correct,
    explanation: r.explanation,
    sortOrder: r.sort_order,
  }));
}

export async function quizForStudents(lessonIds: string[]): Promise<Map<string, QuizQuestionPublic[]>> {
  const out = new Map<string, QuizQuestionPublic[]>();
  if (lessonIds.length === 0) return out;
  for (const r of await quizRows(lessonIds)) {
    const list = out.get(r.lesson_id) ?? [];
    list.push({ id: r.id, question: r.question, options: r.options });
    out.set(r.lesson_id, list);
  }
  return out;
}

export type LastAttempt = { score: number; total: number; at: string };

export async function lastAttempts(studentId: string, lessonIds: string[]): Promise<Map<string, LastAttempt>> {
  const out = new Map<string, LastAttempt>();
  if (lessonIds.length === 0) return out;
  for (let i = 0; i < lessonIds.length; i += 200) {
    const { data } = await adminDb()
      .from("lesson_quiz_attempts")
      .select("lesson_id, score, total, created_at")
      .eq("student_id", studentId)
      .in("lesson_id", lessonIds.slice(i, i + 200))
      .order("created_at", { ascending: false });
    for (const a of (data ?? []) as { lesson_id: string; score: number; total: number; created_at: string }[]) {
      if (!out.has(a.lesson_id)) out.set(a.lesson_id, { score: a.score, total: a.total, at: a.created_at });
    }
  }
  return out;
}

export { prettySize } from "@/lib/lesson-format";

/** Keep a readable, safe file name ending in .pdf */
export function cleanPdfName(raw: string): string {
  const base = String(raw ?? "")
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  const name = base || "Lesson file";
  return /\.pdf$/i.test(name) ? name : `${name}.pdf`;
}

/** The lesson keeps the old single "type" in sync for the pages that still read it. */
export function legacyType(videoUrl: string | null, body: string | null, hasFiles: boolean): { content_type: string; content_url: string | null } {
  if (videoUrl) return { content_type: "video", content_url: videoUrl };
  if (body) return { content_type: "text", content_url: body };
  if (hasFiles) return { content_type: "pdf", content_url: null };
  return { content_type: "text", content_url: null };
}
