import "server-only";

import { getAppUser } from "@/lib/supabase/auth";
import { adminDb } from "@/lib/manual-payments";
import { getWizardHierarchy, loadSessionFromLessons, type WizardUnit } from "@/lib/qcm-wizard-loader";
import { richToHtml } from "@/lib/rich-text";

/**
 * Offline MCQs (server side). A student with an active MCQ subscription can keep the
 * questions of his subscribed year on his phone, for practice without internet.
 * Offline answers are practice only: nothing is sent back or counted.
 */

export const OFFLINE_QCM_DAYS = 3;
/** Most lessons per download request (the phone asks several times for a big download). */
export const MAX_LESSONS_PER_REQUEST = 25;

export type OfflineScope = { yearId: string | null; validUntil: string; staff: boolean };

const STAFF = ["super_admin", "admin", "mod"];

/** What this person may keep offline, and until when (3 days, never past the subscription). */
export async function offlineScope(): Promise<{ ok: true; scope: OfflineScope; userId: string } | { ok: false; status: number; error: string }> {
  const me = await getAppUser();
  if (!me) return { ok: false, status: 401, error: "Please sign in." };
  const max = Date.now() + OFFLINE_QCM_DAYS * 86_400_000;
  if (STAFF.includes(me.role)) return { ok: true, userId: me.id, scope: { yearId: null, validUntil: new Date(max).toISOString(), staff: true } };
  const { data } = await adminDb()
    .from("qcm_subscriptions")
    .select("year_id, expires_at, created_at")
    .eq("user_id", me.id)
    .eq("status", "active")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1);
  const sub = ((data ?? []) as { year_id: string; expires_at: string }[])[0];
  if (!sub) return { ok: false, status: 403, error: "Offline MCQs need an active subscription." };
  const until = Math.min(max, new Date(sub.expires_at).getTime());
  return { ok: true, userId: me.id, scope: { yearId: sub.year_id, validUntil: new Date(until).toISOString(), staff: false } };
}

/** Units → modules → lessons the student may download (with question counts). */
export async function offlineCatalog(scope: OfflineScope): Promise<WizardUnit[]> {
  const units = await getWizardHierarchy(scope.yearId ?? undefined);
  return units
    .map((u) => ({ ...u, specialties: u.specialties.map((s) => ({ ...s, lessons: s.lessons.filter((l) => l.questionCount > 0) })).filter((s) => s.lessons.length > 0) }))
    .filter((u) => u.specialties.length > 0);
}

export type OfflineQuestion = {
  id: string;
  lessonId: string;
  prompt: string;
  promptEn: string | null;
  explanation: string | null;
  explanationEn: string | null;
  difficulty: string | null;
  imageUrl: string | null;
  examYear: string | null;
  sessionType: string | null;
  options: { id: string; text: string; textEn: string | null; isCorrect: boolean }[];
};

/** The questions of these lessons (only lessons of the student's subscribed year). */
export async function offlineQuestions(scope: OfflineScope, lessonIds: string[]): Promise<{ ok: true; questions: OfflineQuestion[] } | { ok: false; error: string }> {
  const ids = Array.from(new Set(lessonIds)).slice(0, MAX_LESSONS_PER_REQUEST);
  if (ids.length === 0) return { ok: true, questions: [] };
  // every lesson must belong to the subscribed year
  const allowed = new Set<string>();
  for (const u of await offlineCatalog(scope)) for (const s of u.specialties) for (const l of s.lessons) allowed.add(l.id);
  if (ids.some((id) => !allowed.has(id))) return { ok: false, error: "Some of these lessons are not in your subscription." };

  // questions per lesson (lesson id kept on each question)
  const { data: rows } = await adminDb().from("qcm_questions").select("id, lesson_id").in("lesson_id", ids).eq("is_active", true);
  const lessonOf = new Map(((rows ?? []) as { id: string; lesson_id: string }[]).map((r) => [r.id, r.lesson_id]));
  const loaded = await loadSessionFromLessons(ids);
  // a question needs at least two options to be practised
  const questions: OfflineQuestion[] = (loaded?.questions ?? []).filter((q) => q.options.length >= 2).map((q) => ({
    id: q.id,
    lessonId: lessonOf.get(q.id) ?? ids[0],
    prompt: q.prompt,
    promptEn: q.promptEn,
    explanation: q.explanation ? richToHtml(q.explanation) : null,
    explanationEn: q.explanationEn ? richToHtml(q.explanationEn) : null,
    difficulty: q.difficulty,
    imageUrl: q.imageUrl,
    examYear: q.examYear,
    sessionType: q.sessionType,
    options: q.options.map((o) => ({ id: o.id, text: o.text, textEn: o.textEn, isCorrect: o.isCorrect })),
  }));
  return { ok: true, questions };
}
