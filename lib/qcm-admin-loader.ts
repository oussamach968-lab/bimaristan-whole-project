import { createClient } from "@/lib/supabase/server";

export type AdminUnit = {
  id: string;
  title: string;
  studyYear: number | null;
  isActive: boolean;
  specialtyCount: number;
};

export type AdminSpecialty = {
  id: string;
  title: string;
  isActive: boolean;
  lessonCount: number;
};

export type AdminLesson = {
  id: string;
  title: string;
  isActive: boolean;
  questionCount: number;
};

export type AdminQuestionOption = {
  id: string;
  text: string;
  textEn: string;
  isCorrect: boolean;
};

export type AdminQuestion = {
  id: string;
  questionText: string;
  explanation: string | null;
  questionTextEn: string;
  explanationEn: string;
  difficulty: string | null;
  isActive: boolean;
  optionCount: number;
  options: AdminQuestionOption[];
  examYear: string | null;
  sessionType: "regular" | "rattrapage" | null;
  imageUrl: string | null;
};

/** All units with a count of their specialties (modules). */
export async function getUnits(): Promise<AdminUnit[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("qcm_units")
    .select("id, title, study_year, is_active")
    .order("sort_order", { ascending: true })
    .order("title", { ascending: true });

  const rows = (data ?? []) as unknown as {
    id: string;
    title: string;
    study_year: number | null;
    is_active: boolean;
  }[];

  const out: AdminUnit[] = [];
  for (const u of rows) {
    const { count } = await supabase
      .from("qcm_modules")
      .select("id", { count: "exact", head: true })
      .eq("unit_id", u.id);
    out.push({
      id: u.id,
      title: u.title,
      studyYear: u.study_year,
      isActive: u.is_active,
      specialtyCount: count ?? 0,
    });
  }
  return out;
}

export async function getUnit(unitId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("qcm_units")
    .select("id, title, study_year")
    .eq("id", unitId)
    .maybeSingle();
  return (data as unknown as { id: string; title: string; study_year: number | null } | null) ?? null;
}

/** Specialties (modules) within a unit, with lesson counts. */
export async function getSpecialties(unitId: string): Promise<AdminSpecialty[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("qcm_modules")
    .select("id, title, is_active")
    .eq("unit_id", unitId)
    .order("title", { ascending: true });

  const rows = (data ?? []) as unknown as {
    id: string;
    title: string;
    is_active: boolean;
  }[];

  const out: AdminSpecialty[] = [];
  for (const s of rows) {
    const { count } = await supabase
      .from("qcm_lessons")
      .select("id", { count: "exact", head: true })
      .eq("module_id", s.id);
    out.push({
      id: s.id,
      title: s.title,
      isActive: s.is_active,
      lessonCount: count ?? 0,
    });
  }
  return out;
}

export async function getSpecialty(specialtyId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("qcm_modules")
    .select("id, title, unit_id")
    .eq("id", specialtyId)
    .maybeSingle();
  return (data as unknown as { id: string; title: string; unit_id: string } | null) ?? null;
}

/** Lessons within a specialty, with question counts. */
export async function getLessons(specialtyId: string): Promise<AdminLesson[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("qcm_lessons")
    .select("id, title, is_active")
    .eq("module_id", specialtyId)
    .order("sort_order", { ascending: true })
    .order("title", { ascending: true });

  const rows = (data ?? []) as unknown as {
    id: string;
    title: string;
    is_active: boolean;
  }[];

  const out: AdminLesson[] = [];
  for (const l of rows) {
    const { count } = await supabase
      .from("qcm_questions")
      .select("id", { count: "exact", head: true })
      .eq("lesson_id", l.id);
    out.push({
      id: l.id,
      title: l.title,
      isActive: l.is_active,
      questionCount: count ?? 0,
    });
  }
  return out;
}

export async function getLesson(lessonId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("qcm_lessons")
    .select("id, title, module_id")
    .eq("id", lessonId)
    .maybeSingle();
  return (data as unknown as { id: string; title: string; module_id: string } | null) ?? null;
}

/** Questions within a lesson. */
export async function getQuestions(lessonId: string): Promise<AdminQuestion[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("qcm_questions")
    .select("id, question_text, question_text_en, explanation, explanation_en, difficulty, is_active, exam_year, session_type, image_url, qcm_options(id, option_text, option_text_en, is_correct, sort_order)")
    .eq("lesson_id", lessonId)
    .order("created_at", { ascending: true });

  const rows = (data ?? []) as unknown as {
    id: string;
    question_text: string;
    question_text_en: string | null;
    explanation: string | null;
    explanation_en: string | null;
    difficulty: string | null;
    is_active: boolean;
    exam_year: string | null;
    session_type: string | null;
    image_url: string | null;
    qcm_options: { id: string; option_text: string; option_text_en: string | null; is_correct: boolean; sort_order: number | null }[];
  }[];

  return rows.map((q) => {
    const options = [...(q.qcm_options ?? [])]
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((o) => ({ id: o.id, text: o.option_text, textEn: o.option_text_en ?? "", isCorrect: o.is_correct }));
    return {
      id: q.id,
      questionText: q.question_text,
      questionTextEn: q.question_text_en ?? "",
      explanation: q.explanation,
      explanationEn: q.explanation_en ?? "",
      difficulty: q.difficulty,
      isActive: q.is_active,
      optionCount: options.length,
      options,
      imageUrl: q.image_url ?? null,
      examYear: q.exam_year ?? null,
      sessionType: (q.session_type ?? null) as "regular" | "rattrapage" | null,
    };
  });
}

/* ------------------------------ Faculty + Year ---------------------------- */

export type AdminFaculty = {
  id: string;
  name: string;
  isActive: boolean;
  yearCount: number;
};

export type AdminYear = {
  id: string;
  label: string;
  yearNumber: number | null;
  isActive: boolean;
  unitCount: number;
};

export async function getFaculties(): Promise<AdminFaculty[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("qcm_faculties")
    .select("id, name, is_active")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  const rows = (data ?? []) as unknown as {
    id: string; name: string; is_active: boolean;
  }[];
  const out: AdminFaculty[] = [];
  for (const f of rows) {
    const { count } = await supabase
      .from("qcm_years")
      .select("id", { count: "exact", head: true })
      .eq("faculty_id", f.id);
    out.push({ id: f.id, name: f.name, isActive: f.is_active, yearCount: count ?? 0 });
  }
  return out;
}

export async function getFaculty(facultyId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("qcm_faculties")
    .select("id, name")
    .eq("id", facultyId)
    .maybeSingle();
  return (data as unknown as { id: string; name: string } | null) ?? null;
}

export async function getYears(facultyId: string): Promise<AdminYear[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("qcm_years")
    .select("id, label, year_number, is_active")
    .eq("faculty_id", facultyId)
    .order("sort_order", { ascending: true })
    .order("year_number", { ascending: true });
  const rows = (data ?? []) as unknown as {
    id: string; label: string; year_number: number | null; is_active: boolean;
  }[];
  const out: AdminYear[] = [];
  for (const y of rows) {
    const { count } = await supabase
      .from("qcm_units")
      .select("id", { count: "exact", head: true })
      .eq("year_id", y.id);
    out.push({
      id: y.id, label: y.label, yearNumber: y.year_number,
      isActive: y.is_active, unitCount: count ?? 0,
    });
  }
  return out;
}

export async function getYear(yearId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("qcm_years")
    .select("id, label, faculty_id")
    .eq("id", yearId)
    .maybeSingle();
  return (data as unknown as { id: string; label: string; faculty_id: string } | null) ?? null;
}

/** Units within a year (replaces the old top-level getUnits for the new flow). */
export async function getUnitsByYear(yearId: string): Promise<AdminUnit[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("qcm_units")
    .select("id, title, study_year, is_active")
    .eq("year_id", yearId)
    .order("sort_order", { ascending: true })
    .order("title", { ascending: true });
  const rows = (data ?? []) as unknown as {
    id: string; title: string; study_year: number | null; is_active: boolean;
  }[];
  const out: AdminUnit[] = [];
  for (const u of rows) {
    const { count } = await supabase
      .from("qcm_modules")
      .select("id", { count: "exact", head: true })
      .eq("unit_id", u.id);
    out.push({
      id: u.id, title: u.title, studyYear: u.study_year,
      isActive: u.is_active, specialtyCount: count ?? 0,
    });
  }
  return out;
}
