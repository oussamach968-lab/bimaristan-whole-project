import type { SessionFilter } from "@/lib/qcm-session-filter";
import { createClient } from "@/lib/supabase/server";

export type WizardLesson = { id: string; title: string; questionCount: number };
export type WizardSpecialty = {
  id: string;
  title: string;
  questionCount: number;
  lessons: WizardLesson[];
};
export type WizardUnit = {
  id: string;
  title: string;
  studyYear: number | null;
  specialties: WizardSpecialty[];
};

/** Active hierarchy for the New Session wizard.
 *  When `yearId` is provided, only units in that year are returned (scoping the
 *  wizard to the student's subscribed faculty+year).
 *
 *  Fast path: one database call (0049_wizard_hierarchy_fast.sql).
 *  Fallback when that file has not been run yet: the same data, but loaded level
 *  by level with every branch fetched at the same time (not one after another). */
export async function getWizardHierarchy(yearId?: string): Promise<WizardUnit[]> {
  const supabase = await createClient();

  try {
    const { data, error } = await (supabase as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
    }).rpc("qcm_wizard_hierarchy", { p_year_id: yearId ?? null });
    if (!error && Array.isArray(data)) return data as WizardUnit[];
  } catch {
    // fall through to the slower path
  }

  let unitQuery = supabase
    .from("qcm_units")
    .select("id, title, study_year")
    .eq("is_active", true);

  if (yearId) unitQuery = unitQuery.eq("year_id", yearId);

  const { data: unitRows } = await unitQuery
    .order("sort_order", { ascending: true })
    .order("title", { ascending: true });

  const units = (unitRows ?? []) as unknown as {
    id: string; title: string; study_year: number | null;
  }[];

  return Promise.all(
    units.map(async (u): Promise<WizardUnit> => {
      const { data: specRows } = await supabase
        .from("qcm_modules")
        .select("id, title")
        .eq("unit_id", u.id)
        .eq("is_active", true)
        .order("title", { ascending: true });
      const specs = (specRows ?? []) as unknown as { id: string; title: string }[];

      const specialties = await Promise.all(
        specs.map(async (s): Promise<WizardSpecialty> => {
          const { data: lessonRows } = await supabase
            .from("qcm_lessons")
            .select("id, title")
            .eq("module_id", s.id)
            .eq("is_active", true)
            .order("sort_order", { ascending: true })
            .order("title", { ascending: true });
          const lessonsRaw = (lessonRows ?? []) as unknown as { id: string; title: string }[];

          const lessons = await Promise.all(
            lessonsRaw.map(async (l): Promise<WizardLesson> => {
              const { count } = await supabase
                .from("qcm_questions")
                .select("id", { count: "exact", head: true })
                .eq("lesson_id", l.id)
                .eq("is_active", true);
              return { id: l.id, title: l.title, questionCount: count ?? 0 };
            })
          );
          const specCount = lessons.reduce((n, l) => n + l.questionCount, 0);
          return { id: s.id, title: s.title, questionCount: specCount, lessons };
        })
      );
      return { id: u.id, title: u.title, studyYear: u.study_year, specialties };
    })
  );
}

/** True if the signed-in user has an active subscription. */
export async function hasActiveSubscription(userId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("subscriptions")
    .select("id")
    .eq("user_id", userId)
    .eq("status", "active")
    .limit(1);
  return (data?.length ?? 0) > 0;
}

/** Load a session from a specific set of lesson ids (the ones the user checked). */
export async function loadSessionFromLessons(lessonIds: string[], filter?: SessionFilter | null) {
  if (lessonIds.length === 0) return null;
  const supabase = await createClient();

  let query = supabase
    .from("qcm_questions")
    .select("id, question_text, question_text_en, explanation, explanation_en, difficulty, exam_year, session_type, image_url, lesson_id, qcm_options(id, option_text, option_text_en, is_correct, sort_order)")
    .in("lesson_id", lessonIds)
    .eq("is_active", true);
  // Only exam years and/or session type the student picked (narrows, never widens).
  if (filter?.years.length) query = query.in("exam_year", filter.years);
  if (filter?.type) query = query.eq("session_type", filter.type);
  const { data: questions } = await query.order("created_at", { ascending: true });

  const qRows = (questions ?? []) as unknown as {
    id: string; question_text: string; question_text_en: string | null;
    explanation: string | null; explanation_en: string | null; difficulty: string | null;
    exam_year: string | null; session_type: string | null; image_url: string | null;
    qcm_options: { id: string; option_text: string; option_text_en: string | null; is_correct: boolean; sort_order: number | null }[];
  }[];

  if (qRows.length === 0) return null;

  qRows.sort((a, b) => {
    const ya = a.exam_year ? parseInt(a.exam_year) : 0;
    const yb = b.exam_year ? parseInt(b.exam_year) : 0;
    if (yb !== ya) return yb - ya;
    const sa = a.session_type === "rattrapage" ? 1 : 0;
    const sb = b.session_type === "rattrapage" ? 1 : 0;
    return sa - sb;
  });

  return {
    moduleId: lessonIds[0],
    moduleTitle: "Practice Session",
    questions: qRows.map((q) => {
      const opts = [...(q.qcm_options ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
      const correctCount = opts.filter((o) => o.is_correct).length;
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
        multiSelect: correctCount > 1,
        options: opts.map((o) => ({ id: o.id, text: o.option_text, textEn: o.option_text_en ?? null, isCorrect: o.is_correct })),
      };
    }),
  };
}

/** Given lesson ids, find which faculty+year they belong to (via unit→year,
 *  year→faculty). Used to enforce the subscription scope at session launch.
 *  One nested query; falls back to the step-by-step lookup if the nested
 *  result is not in the expected shape. */
export async function getScopeForLessons(
  lessonIds: string[]
): Promise<{ facultyId: string; yearId: string } | null> {
  if (lessonIds.length === 0) return null;
  const supabase = await createClient();

  try {
    const { data } = await supabase
      .from("qcm_lessons")
      .select("module_id, qcm_modules(unit_id, qcm_units(year_id, qcm_years(faculty_id)))")
      .in("id", lessonIds)
      .limit(1);
    const row = (data?.[0] ?? null) as unknown as {
      qcm_modules?: { qcm_units?: { year_id?: string; qcm_years?: { faculty_id?: string } | null } | null } | null;
    } | null;
    const yearId = row?.qcm_modules?.qcm_units?.year_id;
    const facultyId = row?.qcm_modules?.qcm_units?.qcm_years?.faculty_id;
    if (yearId && facultyId) return { facultyId, yearId };
  } catch {
    // fall back below
  }
  return getScopeForLessonsStepByStep(lessonIds);
}

async function getScopeForLessonsStepByStep(
  lessonIds: string[]
): Promise<{ facultyId: string; yearId: string } | null> {
  const supabase = await createClient();

  // lesson -> module
  const { data: lessons } = await supabase
    .from("qcm_lessons")
    .select("module_id")
    .in("id", lessonIds)
    .limit(1);
  const moduleId = (lessons?.[0] as unknown as { module_id: string } | undefined)?.module_id;
  if (!moduleId) return null;

  // module -> unit
  const { data: mod } = await supabase
    .from("qcm_modules")
    .select("unit_id")
    .eq("id", moduleId)
    .maybeSingle();
  const unitId = (mod as unknown as { unit_id: string } | null)?.unit_id;
  if (!unitId) return null;

  // unit -> year
  const { data: unit } = await supabase
    .from("qcm_units")
    .select("year_id")
    .eq("id", unitId)
    .maybeSingle();
  const yearId = (unit as unknown as { year_id: string } | null)?.year_id;
  if (!yearId) return null;

  // year -> faculty
  const { data: year } = await supabase
    .from("qcm_years")
    .select("faculty_id")
    .eq("id", yearId)
    .maybeSingle();
  const facultyId = (year as unknown as { faculty_id: string } | null)?.faculty_id;
  if (!facultyId) return null;

  return { facultyId, yearId };
}

/** Exam years available in the student's scope (newest first), or null if 0052 has not been run. */
export async function getExamYears(yearId?: string): Promise<string[] | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await (supabase as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
    }).rpc("qcm_exam_years", { p_year_id: yearId ?? null });
    if (error || !Array.isArray(data)) return null;
    return (data as unknown[]).filter((y): y is string => typeof y === "string");
  } catch {
    return null;
  }
}
