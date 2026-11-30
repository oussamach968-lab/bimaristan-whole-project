import { createClient } from "@/lib/supabase/server";
import { looseClient } from "@/lib/loose-db";
import { adminDb } from "@/lib/manual-payments";
import type { LoadedSession } from "@/lib/qcm-loader";

/* ------------------------------ smart revision ------------------------------ */

export type RevisionQueue = { due: number; queue: number; mastered: number; nextDue: string | null; ids: string[] };

const EMPTY: RevisionQueue = { due: 0, queue: 0, mastered: 0, nextDue: null, ids: [] };

/** The signed-in student's revision queue (worked out in the database from past answers). */
export async function getRevisionQueue(limit = 50): Promise<RevisionQueue> {
  try {
    const db = await looseClient();
    const { data, error } = await db.rpc("qcm_revision_queue", { p_limit: limit });
    if (error || !data) return EMPTY;
    const r = data as { due?: number; queue?: number; mastered?: number; next_due?: string | null; ids?: string[] };
    return {
      due: Number(r.due) || 0,
      queue: Number(r.queue) || 0,
      mastered: Number(r.mastered) || 0,
      nextDue: r.next_due ?? null,
      ids: Array.isArray(r.ids) ? r.ids : [],
    };
  } catch {
    return EMPTY;
  }
}

/** Keep only the questions the signed-in student may practise (subscription scope), same order. */
export async function accessibleQuestions(ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const db = await looseClient();
  const { data, error } = await db.rpc("qcm_accessible_questions", { p_ids: ids });
  if (error || !Array.isArray(data)) return [];
  return data as string[];
}

/** A session made of exactly these questions, in this order. */
export async function loadSessionFromQuestionIds(ids: string[], title: string): Promise<LoadedSession | null> {
  if (ids.length === 0) return null;
  const supabase = await createClient();
  const rows: {
    id: string; question_text: string; question_text_en: string | null;
    explanation: string | null; explanation_en: string | null; difficulty: string | null;
    exam_year: string | null; session_type: string | null; image_url: string | null; module_id: string | null;
    qcm_options: { id: string; option_text: string; option_text_en: string | null; is_correct: boolean; sort_order: number | null }[];
  }[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data } = await supabase
      .from("qcm_questions")
      .select("id, question_text, question_text_en, explanation, explanation_en, difficulty, exam_year, session_type, image_url, module_id, qcm_options(id, option_text, option_text_en, is_correct, sort_order)")
      .in("id", ids.slice(i, i + 100))
      .eq("is_active", true);
    rows.push(...((data ?? []) as unknown as typeof rows));
  }
  const byId = new Map(rows.map((r) => [r.id, r]));
  const ordered = ids.map((id) => byId.get(id)).filter(Boolean) as typeof rows;
  if (ordered.length === 0) return null;

  return {
    moduleId: ordered[0].module_id ?? ordered[0].id,
    moduleTitle: title,
    questions: ordered.map((q) => {
      const opts = [...(q.qcm_options ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
      return {
        id: q.id,
        prompt: q.question_text,
        promptEn: q.question_text_en ?? null,
        explanation: q.explanation,
        explanationEn: q.explanation_en ?? null,
        difficulty: q.difficulty,
        imageUrl: q.image_url ?? null,
        examYear: q.exam_year ?? null,
        sessionType: (q.session_type ?? null) as "regular" | "rattrapage" | null,
        multiSelect: opts.filter((o) => o.is_correct).length > 1,
        options: opts.map((o) => ({ id: o.id, text: o.option_text, textEn: o.option_text_en ?? null, isCorrect: o.is_correct })),
      };
    }),
  };
}

/* ------------------------------ resume a session ------------------------------ */

/** What the session screen needs to continue exactly where the student stopped. */
export type DraftState = {
  currentId: string | null;
  picks: Record<string, string[]>;
  checked: string[];
  marked: string[];
  skipped: string[];
  crossed: Record<string, string[]>;
  /** Seconds already spent (stopwatch). */
  elapsed: number;
  /** Exam mode with a timer: seconds left. null = no timer. */
  remaining: number | null;
  /** Exam mode: the student already pressed Start (and chose the time). */
  started: boolean;
  chosenMin: number | null;
};

export type SessionDraft = {
  title: string;
  query: string;
  mode: "exam" | "basic";
  questionIds: string[];
  state: DraftState;
  answered: number;
  total: number;
  updatedAt: string;
};

export async function getDraft(userId: string): Promise<SessionDraft | null> {
  try {
    const { data } = await adminDb()
      .from("qcm_session_drafts")
      .select("title, query, mode, question_ids, state, answered, total, updated_at")
      .eq("user_id", userId)
      .maybeSingle();
    const d = data as {
      title: string; query: string; mode: "exam" | "basic"; question_ids: string[]; state: DraftState;
      answered: number; total: number; updated_at: string;
    } | null;
    if (!d) return null;
    return { title: d.title, query: d.query, mode: d.mode, questionIds: d.question_ids, state: d.state, answered: d.answered, total: d.total, updatedAt: d.updated_at };
  } catch {
    return null;
  }
}
