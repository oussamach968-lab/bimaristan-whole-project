import "server-only";

import { adminDb } from "@/lib/manual-payments";

export type BookmarkItem = {
  questionId: string;
  questionText: string | null;
  questionTextEn: string | null;
  explanation: string | null;
  explanationEn: string | null;
  correct: { text: string | null; textEn: string | null }[];
  moduleId: string | null;
  moduleTitle: string | null;
  lessonTitle: string | null;
  savedAt: string;
};
export type BookmarksPage = { total: number; modules: { id: string; title: string; count: number }[]; items: BookmarkItem[] };
export const BOOKMARKS_PAGE_SIZE = 30;

type Row = { question_id: string; created_at: string };
type Q = { id: string; question_text: string | null; question_text_en: string | null; explanation: string | null; explanation_en: string | null; lesson_id: string | null };

async function allMine(userId: string) {
  const db = adminDb();
  const { data } = await db.from("qcm_bookmarks").select("question_id, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(2000);
  const rows = (data ?? []) as Row[];
  if (!rows.length) return { rows, qs: new Map<string, Q>(), lessons: new Map<string, { title: string; module_id: string | null }>(), mods: new Map<string, string>() };
  const ids = rows.map((r) => r.question_id);
  const qs = new Map<string, Q>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data: q } = await db.from("qcm_questions").select("id, question_text, question_text_en, explanation, explanation_en, lesson_id").in("id", ids.slice(i, i + 200)).eq("is_active", true);
    for (const x of (q ?? []) as Q[]) qs.set(x.id, x);
  }
  const lids = Array.from(new Set(Array.from(qs.values()).map((q) => q.lesson_id).filter((x): x is string => !!x)));
  const { data: ls } = lids.length ? await db.from("qcm_lessons").select("id, title, module_id").in("id", lids) : { data: [] };
  const lessons = new Map(((ls ?? []) as { id: string; title: string; module_id: string | null }[]).map((l) => [l.id, { title: l.title, module_id: l.module_id }]));
  const mids = Array.from(new Set(Array.from(lessons.values()).map((l) => l.module_id).filter((x): x is string => !!x)));
  const { data: ms } = mids.length ? await db.from("qcm_modules").select("id, title").in("id", mids) : { data: [] };
  const mods = new Map(((ms ?? []) as { id: string; title: string }[]).map((m) => [m.id, m.title]));
  return { rows: rows.filter((r) => qs.has(r.question_id)), qs, lessons, mods };
}

const moduleOf = (q: Q | undefined, lessons: Map<string, { title: string; module_id: string | null }>) => (q?.lesson_id ? lessons.get(q.lesson_id)?.module_id ?? null : null);

/** The student's bookmarked question ids (newest first), optionally for one module. */
export async function bookmarkIds(userId: string, moduleId: string | null): Promise<string[]> {
  const { rows, qs, lessons } = await allMine(userId);
  return rows.filter((r) => !moduleId || moduleOf(qs.get(r.question_id), lessons) === moduleId).map((r) => r.question_id);
}

export async function bookmarksPage(userId: string, moduleId: string | null, page: number): Promise<BookmarksPage> {
  const { rows, qs, lessons, mods } = await allMine(userId);
  const counts = new Map<string, number>();
  for (const r of rows) {
    const m = moduleOf(qs.get(r.question_id), lessons);
    if (m) counts.set(m, (counts.get(m) ?? 0) + 1);
  }
  const filtered = rows.filter((r) => !moduleId || moduleOf(qs.get(r.question_id), lessons) === moduleId);
  const slice = filtered.slice((page - 1) * BOOKMARKS_PAGE_SIZE, page * BOOKMARKS_PAGE_SIZE);
  const ids = slice.map((r) => r.question_id);
  const { data: opts } = ids.length
    ? await adminDb().from("qcm_options").select("question_id, option_text, option_text_en, is_correct, sort_order").in("question_id", ids).eq("is_correct", true).order("sort_order", { ascending: true })
    : { data: [] };
  const correct = new Map<string, { text: string | null; textEn: string | null }[]>();
  for (const o of (opts ?? []) as { question_id: string; option_text: string | null; option_text_en: string | null }[]) {
    const l = correct.get(o.question_id) ?? [];
    l.push({ text: o.option_text, textEn: o.option_text_en });
    correct.set(o.question_id, l);
  }
  return {
    total: filtered.length,
    modules: Array.from(counts.entries()).map(([id, count]) => ({ id, title: mods.get(id) ?? "Other", count })).sort((a, b) => b.count - a.count),
    items: slice.map((r) => {
      const q = qs.get(r.question_id)!;
      const l = q.lesson_id ? lessons.get(q.lesson_id) : undefined;
      const m = l?.module_id ?? null;
      return {
        questionId: q.id,
        questionText: q.question_text,
        questionTextEn: q.question_text_en,
        explanation: q.explanation,
        explanationEn: q.explanation_en,
        correct: correct.get(q.id) ?? [],
        moduleId: m,
        moduleTitle: m ? mods.get(m) ?? null : null,
        lessonTitle: l?.title ?? null,
        savedAt: r.created_at,
      };
    }),
  };
}
