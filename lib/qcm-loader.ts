import { createClient } from "@/lib/supabase/server";

export type QcmModuleSummary = {
  id: string;
  title: string;
  specialty: string | null;
  studyYear: number | null;
  questionCount: number;
};

export type SessionOption = {
  id: string;
  text: string;       // French (primary)
  textEn: string | null; // English (optional)
  isCorrect: boolean;
};

export type SessionQuestion = {
  id: string;
  prompt: string;          // French (primary)
  promptEn: string | null; // English (optional)
  explanation: string | null;
  explanationEn: string | null;
  difficulty: string | null;
  imageUrl: string | null;
  multiSelect: boolean; // true when the question has >1 correct option
  options: SessionOption[];
  examYear: string | null;
  sessionType: "regular" | "rattrapage" | null;
};

export type LoadedSession = {
  moduleId: string;
  moduleTitle: string;
  questions: SessionQuestion[];
};

/** All active QCM modules, with how many active questions each has. */
export async function getActiveModules(): Promise<QcmModuleSummary[]> {
  const supabase = await createClient();

  const { data: modules } = await supabase
    .from("qcm_modules")
    .select("id, title, specialty, study_year")
    .eq("is_active", true)
    .order("title", { ascending: true });

  const rows = (modules ?? []) as unknown as {
    id: string;
    title: string;
    specialty: string | null;
    study_year: number | null;
  }[];

  // Count active questions per module.
  const summaries: QcmModuleSummary[] = [];
  for (const m of rows) {
    const { count } = await supabase
      .from("qcm_questions")
      .select("id", { count: "exact", head: true })
      .eq("module_id", m.id)
      .eq("is_active", true);

    summaries.push({
      id: m.id,
      title: m.title,
      specialty: m.specialty,
      studyYear: m.study_year,
      questionCount: count ?? 0,
    });
  }
  return summaries;
}

/**
 * Load a playable session: every active question in the module with its
 * options. We do NOT send `is_correct` to the client (answers stay server-side
 * until submission), but we do flag whether a question is multi-select.
 */
export async function loadSession(moduleId: string): Promise<LoadedSession | null> {
  const supabase = await createClient();

  const { data: mod } = await supabase
    .from("qcm_modules")
    .select("id, title, is_active")
    .eq("id", moduleId)
    .maybeSingle();

  if (!mod) return null;
  const moduleRow = mod as unknown as { id: string; title: string };

  const { data: questions } = await supabase
    .from("qcm_questions")
    .select("id, question_text, question_text_en, explanation, explanation_en, difficulty, exam_year, session_type, image_url, qcm_options(id, option_text, option_text_en, is_correct, sort_order)")
    .eq("module_id", moduleId)
    .eq("is_active", true)
    .order("created_at", { ascending: true });

  const qRows = (questions ?? []) as unknown as {
    id: string;
    question_text: string;
    explanation: string | null;
    difficulty: string | null;
    question_text_en: string | null;
    explanation_en: string | null;
    exam_year: string | null;
    session_type: string | null;
    image_url: string | null;
    qcm_options: {
      id: string;
      option_text: string;
      option_text_en: string | null;
      is_correct: boolean;
      sort_order: number | null;
    }[];
  }[];


  qRows.sort((a, b) => {
    const ya = a.exam_year ? parseInt(a.exam_year) : 0;
    const yb = b.exam_year ? parseInt(b.exam_year) : 0;
    if (yb !== ya) return yb - ya; // newest year first; no-year goes last
    const sa = a.session_type === "rattrapage" ? 1 : 0;
    const sb = b.session_type === "rattrapage" ? 1 : 0;
    return sa - sb; // regular before rattrapage within same year
  });

  const mapped: SessionQuestion[] = qRows.map((q) => {
    const opts = [...(q.qcm_options ?? [])].sort(
      (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
    );
    const correctCount = opts.filter((o) => o.is_correct).length;
    return {
      id: q.id,
      prompt: q.question_text,
      explanation: q.explanation,
      difficulty: q.difficulty,
      imageUrl: q.image_url ?? null,
      promptEn: q.question_text_en ?? null,
      explanationEn: q.explanation_en ?? null,
      examYear: q.exam_year ?? null,
      sessionType: (q.session_type ?? null) as "regular" | "rattrapage" | null,
      multiSelect: correctCount > 1,
      options: opts.map((o) => ({
        id: o.id,
        text: o.option_text,
        textEn: o.option_text_en ?? null,
        isCorrect: o.is_correct,
      })),
    };
  });

  return {
    moduleId: moduleRow.id,
    moduleTitle: moduleRow.title,
    questions: mapped,
  };
}

/**
 * Build a session from a set of LESSON ids (what the wizard collects).
 * Pulls every active question in those lessons with its options.
 */
export async function loadSessionFromLessons(
  lessonIds: string[]
): Promise<LoadedSession | null> {
  if (lessonIds.length === 0) return null;
  const supabase = await createClient();

  const { data: questions } = await supabase
    .from("qcm_questions")
    .select(
      "id, question_text, question_text_en, explanation, explanation_en, difficulty, exam_year, session_type, lesson_id, qcm_options(id, option_text, option_text_en, is_correct, sort_order)"
    )
    .in("lesson_id", lessonIds)
    .eq("is_active", true)
    .order("created_at", { ascending: true });

  const qRows = (questions ?? []) as unknown as {
    id: string;
    question_text: string;
    explanation: string | null;
    difficulty: string | null;
    question_text_en: string | null;
    explanation_en: string | null;
    exam_year: string | null;
    session_type: string | null;
    image_url: string | null;
    qcm_options: {
      id: string;
      option_text: string;
      option_text_en: string | null;
      is_correct: boolean;
      sort_order: number | null;
    }[];
  }[];

  if (qRows.length === 0) return null;

  const mapped: SessionQuestion[] = qRows.map((q) => {
    const opts = [...(q.qcm_options ?? [])].sort(
      (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
    );
    const correctCount = opts.filter((o) => o.is_correct).length;
    return {
      id: q.id,
      prompt: q.question_text,
      promptEn: (q as { question_text_en?: string | null }).question_text_en ?? null,
      explanation: q.explanation,
      explanationEn: (q as { explanation_en?: string | null }).explanation_en ?? null,
      difficulty: q.difficulty,
      imageUrl: (q as { image_url?: string | null }).image_url ?? null,
      examYear: (q as { exam_year?: string | null }).exam_year ?? null,
      sessionType: ((q as { session_type?: string | null }).session_type ?? null) as "regular" | "rattrapage" | null,
      multiSelect: correctCount > 1,
      options: opts.map((o) => ({
        id: o.id,
        text: o.option_text,
        textEn: o.option_text_en ?? null,
        isCorrect: o.is_correct,
      })),
    };
  });

  return {
    moduleId: "custom",
    moduleTitle: "Custom Session",
    questions: mapped,
  };
}
