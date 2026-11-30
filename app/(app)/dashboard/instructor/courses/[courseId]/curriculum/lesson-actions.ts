"use server";

import { revalidatePath } from "next/cache";

import { createAdminClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";
import { UUID_RE, adminDb } from "@/lib/manual-payments";
import {
  MAX_PDF_BYTES,
  MAX_QUIZ_QUESTIONS,
  canEditLesson,
  cleanPdfName,
  legacyType,
  lessonRef,
  type LessonRef,
} from "@/lib/lesson-materials";
import { removeCopies } from "@/lib/pdf-stamp";

export type LessonResult = { ok: true; id?: string } | { ok: false; error: string };

async function editable(lessonId: string): Promise<{ ok: true; ref: LessonRef; meId: string } | { ok: false; error: string }> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in again." };
  if (typeof lessonId !== "string" || !UUID_RE.test(lessonId)) return { ok: false, error: "Lesson not found." };
  const ref = await lessonRef(lessonId);
  if (!ref) return { ok: false, error: "Lesson not found." };
  if (!canEditLesson(me, ref)) return { ok: false, error: "Only the course's instructor can change this lesson." };
  return { ok: true, ref, meId: me.id };
}

function refresh(ref: LessonRef) {
  revalidatePath(`/dashboard/instructor/courses/${ref.courseId}/curriculum`);
  revalidatePath(`/dashboard/instructor/courses/${ref.courseId}/curriculum/lesson/${ref.id}`);
  if (ref.courseSlug) revalidatePath(`/dashboard/courses/${ref.courseSlug}/learn`);
}

async function hasFiles(lessonId: string): Promise<boolean> {
  const { data } = await adminDb().from("lesson_files").select("id").eq("lesson_id", lessonId).limit(1);
  return ((data ?? []) as unknown[]).length > 0;
}

async function syncLegacy(lessonId: string) {
  const db = adminDb();
  const { data } = await db.from("course_lessons").select("video_url, body").eq("id", lessonId).maybeSingle();
  const l = data as { video_url: string | null; body: string | null } | null;
  if (!l) return;
  await db.from("course_lessons").update(legacyType(l.video_url, l.body, await hasFiles(lessonId))).eq("id", lessonId);
}

/* ------------------------------ title, video, text ------------------------------ */

export async function saveLessonBasics(
  lessonId: string,
  input: { title: string; videoUrl: string; body: string; isFreePreview: boolean }
): Promise<LessonResult> {
  const r = await editable(lessonId);
  if (!r.ok) return r;
  const title = String(input?.title ?? "").replace(/\s+/g, " ").trim();
  if (!title) return { ok: false, error: "Give the lesson a title." };
  if (title.length > 200) return { ok: false, error: "The title is too long (200 letters at most)." };
  const videoUrl = String(input?.videoUrl ?? "").trim();
  if (videoUrl && !/^https:\/\/\S+$/i.test(videoUrl)) {
    return { ok: false, error: "The video link must start with https:// (Bunny Stream, YouTube or Vimeo)." };
  }
  if (videoUrl.length > 1000) return { ok: false, error: "The video link is too long." };
  const body = String(input?.body ?? "").replace(/\r\n/g, "\n").trim();
  if (body.length > 50_000) return { ok: false, error: "The text is too long (50,000 letters at most)." };

  const { error } = await adminDb()
    .from("course_lessons")
    .update({
      title,
      video_url: videoUrl || null,
      body: body || null,
      is_free_preview: !!input?.isFreePreview,
      ...legacyType(videoUrl || null, body || null, await hasFiles(lessonId)),
    })
    .eq("id", lessonId);
  if (error) return { ok: false, error: "Could not save. Try again." };
  refresh(r.ref);
  return { ok: true };
}

/* ----------------------------------- PDFs ----------------------------------- */

/** Step 1 of an upload: a one-time link the browser uses to send the PDF straight to storage. */
export async function startPdfUpload(
  lessonId: string,
  fileName: string,
  size: number
): Promise<{ ok: true; path: string; token: string } | { ok: false; error: string }> {
  const r = await editable(lessonId);
  if (!r.ok) return r;
  if (!/\.pdf$/i.test(String(fileName ?? ""))) return { ok: false, error: "Only PDF files can be added." };
  if (!(Number(size) > 0)) return { ok: false, error: "This file is empty." };
  if (Number(size) > MAX_PDF_BYTES) return { ok: false, error: "This PDF is bigger than 50 MB. Compress it first." };
  const { data: count } = await adminDb().from("lesson_files").select("id").eq("lesson_id", lessonId);
  if (((count ?? []) as unknown[]).length >= 20) return { ok: false, error: "A lesson can hold 20 files at most." };

  const path = `${lessonId}/${crypto.randomUUID()}.pdf`;
  const { data, error } = await createAdminClient().storage.from("lesson-files").createSignedUploadUrl(path);
  if (error || !data) return { ok: false, error: "Could not start the upload. Try again." };
  return { ok: true, path, token: data.token };
}

/** Step 2: the PDF is in storage; add it to the lesson. */
export async function finishPdfUpload(lessonId: string, path: string, fileName: string, size: number): Promise<LessonResult> {
  const r = await editable(lessonId);
  if (!r.ok) return r;
  if (typeof path !== "string" || !new RegExp(`^${lessonId}/[0-9a-f-]{36}\\.pdf$`, "i").test(path)) {
    return { ok: false, error: "Upload not recognised. Try again." };
  }
  const db = adminDb();
  const { data: last } = await db.from("lesson_files").select("sort_order").eq("lesson_id", lessonId).order("sort_order", { ascending: false }).limit(1);
  const next = (((last ?? []) as { sort_order: number }[])[0]?.sort_order ?? 0) + 1;
  const { data, error } = await db
    .from("lesson_files")
    .insert({
      lesson_id: lessonId,
      name: cleanPdfName(fileName),
      storage_path: path,
      size_bytes: Math.max(0, Math.round(Number(size) || 0)) || null,
      sort_order: next,
      created_by: r.meId,
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "Could not add the file. Try again." };
  await syncLegacy(lessonId);
  refresh(r.ref);
  return { ok: true, id: (data as { id: string }).id };
}

export async function renameLessonFile(fileId: string, name: string): Promise<LessonResult> {
  if (typeof fileId !== "string" || !UUID_RE.test(fileId)) return { ok: false, error: "File not found." };
  const { data } = await adminDb().from("lesson_files").select("lesson_id").eq("id", fileId).maybeSingle();
  const f = data as { lesson_id: string } | null;
  if (!f) return { ok: false, error: "File not found." };
  const r = await editable(f.lesson_id);
  if (!r.ok) return r;
  if (!String(name ?? "").trim()) return { ok: false, error: "The file needs a name." };
  await adminDb().from("lesson_files").update({ name: cleanPdfName(name) }).eq("id", fileId);
  refresh(r.ref);
  return { ok: true };
}

export async function deleteLessonFile(fileId: string): Promise<LessonResult> {
  if (typeof fileId !== "string" || !UUID_RE.test(fileId)) return { ok: false, error: "File not found." };
  const db = adminDb();
  const { data } = await db.from("lesson_files").select("lesson_id, storage_path").eq("id", fileId).maybeSingle();
  const f = data as { lesson_id: string; storage_path: string | null } | null;
  if (!f) return { ok: false, error: "File not found." };
  const r = await editable(f.lesson_id);
  if (!r.ok) return r;
  await removeCopies(fileId);
  const { error } = await db.from("lesson_files").delete().eq("id", fileId);
  if (error) return { ok: false, error: "Could not delete the file. Try again." };
  if (f.storage_path) await createAdminClient().storage.from("lesson-files").remove([f.storage_path]).catch(() => null);
  await syncLegacy(f.lesson_id);
  refresh(r.ref);
  return { ok: true };
}

/* ----------------------------------- quiz ----------------------------------- */

export type QuizInput = { question: string; options: string[]; correct: number[]; explanation: string };

function cleanQuiz(input: QuizInput): { ok: true; row: { question: string; options: string[]; correct: number[]; explanation: string | null } } | { ok: false; error: string } {
  const question = String(input?.question ?? "").trim();
  if (!question) return { ok: false, error: "Write the question." };
  if (question.length > 4000) return { ok: false, error: "The question is too long." };
  const raw = (Array.isArray(input?.options) ? input.options : []).slice(0, 5).map((o) => String(o ?? "").trim());
  const marks = new Set((Array.isArray(input?.correct) ? input.correct : []).map(Number));
  // drop empty options and keep each "correct" mark on its option
  const kept = raw.map((t, i) => ({ t, ok: marks.has(i) })).filter((x) => x.t);
  if (kept.length < 2) return { ok: false, error: "Write at least two options." };
  if (kept.some((x) => x.t.length > 1000)) return { ok: false, error: "An option is too long." };
  const correct = kept.map((x, i) => (x.ok ? i : -1)).filter((i) => i >= 0);
  if (correct.length === 0) return { ok: false, error: "Tick at least one correct option." };
  const explanation = String(input?.explanation ?? "").trim();
  if (explanation.length > 8000) return { ok: false, error: "The explanation is too long." };
  return { ok: true, row: { question, options: kept.map((x) => x.t), correct, explanation: explanation || null } };
}

export async function addQuizQuestion(lessonId: string, input: QuizInput): Promise<LessonResult> {
  const r = await editable(lessonId);
  if (!r.ok) return r;
  const c = cleanQuiz(input);
  if (!c.ok) return c;
  const db = adminDb();
  const { data: existing } = await db.from("lesson_quiz_questions").select("sort_order").eq("lesson_id", lessonId).order("sort_order", { ascending: false });
  const rows = (existing ?? []) as { sort_order: number }[];
  if (rows.length >= MAX_QUIZ_QUESTIONS) return { ok: false, error: `A lesson quiz can hold ${MAX_QUIZ_QUESTIONS} questions at most.` };
  const { data, error } = await db
    .from("lesson_quiz_questions")
    .insert({ lesson_id: lessonId, ...c.row, sort_order: (rows[0]?.sort_order ?? 0) + 1 })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "Could not save the question. Try again." };
  refresh(r.ref);
  return { ok: true, id: (data as { id: string }).id };
}

async function questionLesson(questionId: string): Promise<string | null> {
  if (typeof questionId !== "string" || !UUID_RE.test(questionId)) return null;
  const { data } = await adminDb().from("lesson_quiz_questions").select("lesson_id").eq("id", questionId).maybeSingle();
  return (data as { lesson_id: string } | null)?.lesson_id ?? null;
}

export async function updateQuizQuestion(questionId: string, input: QuizInput): Promise<LessonResult> {
  const lessonId = await questionLesson(questionId);
  if (!lessonId) return { ok: false, error: "Question not found." };
  const r = await editable(lessonId);
  if (!r.ok) return r;
  const c = cleanQuiz(input);
  if (!c.ok) return c;
  const { error } = await adminDb()
    .from("lesson_quiz_questions")
    .update({ ...c.row, updated_at: new Date().toISOString() })
    .eq("id", questionId);
  if (error) return { ok: false, error: "Could not save the question. Try again." };
  refresh(r.ref);
  return { ok: true, id: questionId };
}

export async function deleteQuizQuestion(questionId: string): Promise<LessonResult> {
  const lessonId = await questionLesson(questionId);
  if (!lessonId) return { ok: false, error: "Question not found." };
  const r = await editable(lessonId);
  if (!r.ok) return r;
  const { error } = await adminDb().from("lesson_quiz_questions").delete().eq("id", questionId);
  if (error) return { ok: false, error: "Could not delete the question. Try again." };
  refresh(r.ref);
  return { ok: true };
}

/** Move a question one place up (-1) or down (+1). */
export async function moveQuizQuestion(questionId: string, dir: -1 | 1): Promise<LessonResult> {
  const lessonId = await questionLesson(questionId);
  if (!lessonId) return { ok: false, error: "Question not found." };
  const r = await editable(lessonId);
  if (!r.ok) return r;
  const db = adminDb();
  const { data } = await db.from("lesson_quiz_questions").select("id, sort_order").eq("lesson_id", lessonId).order("sort_order", { ascending: true });
  const list = ((data ?? []) as { id: string; sort_order: number }[]).map((x) => x.id);
  const i = list.indexOf(questionId);
  const j = i + (dir === -1 ? -1 : 1);
  if (i < 0 || j < 0 || j >= list.length) return { ok: true };
  [list[i], list[j]] = [list[j], list[i]];
  for (let k = 0; k < list.length; k++) await db.from("lesson_quiz_questions").update({ sort_order: k + 1 }).eq("id", list[k]);
  refresh(r.ref);
  return { ok: true };
}
