import { looseClient } from "@/lib/loose-db";
import { MISTAKES_PAGE_SIZE, type MistakeEntry, type MistakeOption, type MistakesPage } from "@/lib/mistakes-types";

type RawOption = { text?: string | null; text_en?: string | null };
type RawItem = {
  question_id: string;
  question_text: string | null;
  question_text_en: string | null;
  explanation: string | null;
  explanation_en: string | null;
  answered_at: string;
  module_id: string | null;
  module_title: string | null;
  lesson_title: string | null;
  unit_title: string | null;
  year_label: string | null;
  faculty_name: string | null;
  selected: RawOption[] | null;
  correct: RawOption[] | null;
  deck_ids: string[] | null;
};
type Raw = {
  total_all: number | string;
  total: number | string;
  modules: { id: string | null; title: string; count: number | string }[] | null;
  items: RawItem[] | null;
};

const opt = (o: RawOption): MistakeOption => ({ text: o.text ?? null, textEn: o.text_en ?? null });

/**
 * One page of the student's Mistakes notebook. Uses the same rule as the
 * dashboard card (the latest submitted answer was not fully correct), so both
 * always agree. Returns null when the function is not available yet.
 */
export async function getMistakesPage(moduleId: string | null, page: number): Promise<MistakesPage | null> {
  const db = await looseClient();
  const { data, error } = await db.rpc("qcm_mistakes_list", {
    p_module: moduleId,
    p_limit: MISTAKES_PAGE_SIZE,
    p_offset: Math.max(0, (page - 1) * MISTAKES_PAGE_SIZE),
  });
  if (error || !data) return null;
  const r = data as Raw;

  const items: MistakeEntry[] = (r.items ?? []).map((i) => ({
    questionId: i.question_id,
    questionText: i.question_text,
    questionTextEn: i.question_text_en,
    explanation: i.explanation,
    explanationEn: i.explanation_en,
    answeredAt: i.answered_at,
    moduleId: i.module_id,
    moduleTitle: i.module_title,
    lessonTitle: i.lesson_title,
    unitTitle: i.unit_title,
    yearLabel: i.year_label,
    facultyName: i.faculty_name,
    selected: (i.selected ?? []).map(opt),
    correct: (i.correct ?? []).map(opt),
    deckIds: i.deck_ids ?? [],
  }));

  return {
    totalAll: Number(r.total_all) || 0,
    total: Number(r.total) || 0,
    modules: (r.modules ?? []).map((m) => ({ id: m.id, title: m.title, count: Number(m.count) || 0 })),
    items,
  };
}
