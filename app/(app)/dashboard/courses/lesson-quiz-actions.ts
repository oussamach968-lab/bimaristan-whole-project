"use server";

import { getAppUser } from "@/lib/supabase/auth";
import { UUID_RE, adminDb } from "@/lib/manual-payments";
import { canViewLesson, lessonRef } from "@/lib/lesson-materials";

export type QuizResult =
  | {
      ok: true;
      score: number;
      total: number;
      results: { id: string; correct: number[]; chosen: number[]; right: boolean; explanation: string | null }[];
    }
  | { ok: false; error: string };

/**
 * Grade a lesson quiz on the server (the correct answers never reach the page
 * before this), save the attempt, and send back the correction.
 * A question counts as right only when exactly the correct options are chosen.
 */
export async function submitLessonQuiz(lessonId: string, answers: Record<string, number[]>): Promise<QuizResult> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in again." };
  if (typeof lessonId !== "string" || !UUID_RE.test(lessonId)) return { ok: false, error: "Lesson not found." };
  const ref = await lessonRef(lessonId);
  if (!ref) return { ok: false, error: "Lesson not found." };
  if (!(await canViewLesson(me, ref))) return { ok: false, error: "Enroll in this course to take its quizzes." };

  const { data } = await adminDb()
    .from("lesson_quiz_questions")
    .select("id, options, correct, explanation, sort_order")
    .eq("lesson_id", lessonId)
    .order("sort_order", { ascending: true });
  const qs = (data ?? []) as { id: string; options: string[]; correct: number[]; explanation: string | null }[];
  if (qs.length === 0) return { ok: false, error: "This lesson has no quiz." };

  const given = answers && typeof answers === "object" ? answers : {};
  let score = 0;
  const results = qs.map((q) => {
    const raw = Array.isArray(given[q.id]) ? given[q.id] : [];
    const chosen = [...new Set(raw.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < q.options.length))].sort();
    const correct = [...q.correct].sort();
    const right = chosen.length === correct.length && chosen.every((c, i) => c === correct[i]);
    if (right) score += 1;
    return { id: q.id, correct, chosen, right, explanation: q.explanation };
  });

  await adminDb()
    .from("lesson_quiz_attempts")
    .insert({
      lesson_id: lessonId,
      student_id: me.id,
      score,
      total: qs.length,
      answers: Object.fromEntries(results.map((r) => [r.id, r.chosen])),
    });

  return { ok: true, score, total: qs.length, results };
}
