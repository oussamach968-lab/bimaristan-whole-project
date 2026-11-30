import { adminDb, myFacultyIds } from "@/lib/manual-payments";

export type PendingQuestion = {
  id: string;
  questionText: string;
  explanation: string | null;
  difficulty: string;
  authorName: string;
  options: { text: string; isCorrect: boolean }[];
  createdAt: string;
  /** Faculty the question belongs to (via lesson → module → unit → year). */
  facultyId: string | null;
  /** "Faculty · Year · Module · Lesson", shown on the card. */
  place: string;
};

/**
 * Which faculties a reviewer may review questions for.
 *  - super admin → "all"
 *  - admin       → the faculties they are responsible for (may be empty = nothing)
 *  - anyone else → empty
 */
export type ReviewScope = "all" | string[];

export async function reviewScopeFor(me: { id: string; role: string }): Promise<ReviewScope> {
  if (me.role === "super_admin") return "all";
  if (me.role === "admin") return myFacultyIds(me.id);
  return [];
}

export function inScope(scope: ReviewScope, facultyId: string | null): boolean {
  if (scope === "all") return true;
  return !!facultyId && scope.includes(facultyId);
}

type Place = { facultyId: string | null; place: string };

/** Faculty + readable path for a set of questions (batched, 5 small queries). */
export async function questionPlaces(
  rows: { id: string; lesson_id: string | null; module_id: string | null }[]
): Promise<Map<string, Place>> {
  const db = adminDb();
  const out = new Map<string, Place>();
  if (rows.length === 0) return out;

  const lessonIds = [...new Set(rows.map((r) => r.lesson_id).filter(Boolean))] as string[];
  const lessons = new Map<string, { title: string; module_id: string }>();
  for (let i = 0; i < lessonIds.length; i += 200) {
    const { data } = await db.from("qcm_lessons").select("id, title, module_id").in("id", lessonIds.slice(i, i + 200));
    for (const l of (data ?? []) as { id: string; title: string; module_id: string }[]) lessons.set(l.id, l);
  }

  const moduleIds = [
    ...new Set([
      ...rows.map((r) => r.module_id),
      ...[...lessons.values()].map((l) => l.module_id),
    ].filter(Boolean)),
  ] as string[];
  const modules = new Map<string, { title: string; unit_id: string }>();
  if (moduleIds.length) {
    const { data } = await db.from("qcm_modules").select("id, title, unit_id").in("id", moduleIds);
    for (const m of (data ?? []) as { id: string; title: string; unit_id: string }[]) modules.set(m.id, m);
  }

  const unitIds = [...new Set([...modules.values()].map((m) => m.unit_id).filter(Boolean))];
  const units = new Map<string, { year_id: string }>();
  if (unitIds.length) {
    const { data } = await db.from("qcm_units").select("id, year_id").in("id", unitIds);
    for (const u of (data ?? []) as { id: string; year_id: string }[]) units.set(u.id, u);
  }

  const yearIds = [...new Set([...units.values()].map((u) => u.year_id).filter(Boolean))];
  const years = new Map<string, { label: string; faculty_id: string }>();
  if (yearIds.length) {
    const { data } = await db.from("qcm_years").select("id, label, faculty_id").in("id", yearIds);
    for (const y of (data ?? []) as { id: string; label: string; faculty_id: string }[]) years.set(y.id, y);
  }

  const facIds = [...new Set([...years.values()].map((y) => y.faculty_id).filter(Boolean))];
  const facs = new Map<string, string>();
  if (facIds.length) {
    const { data } = await db.from("qcm_faculties").select("id, name").in("id", facIds);
    for (const f of (data ?? []) as { id: string; name: string }[]) facs.set(f.id, f.name);
  }

  for (const r of rows) {
    const lesson = r.lesson_id ? lessons.get(r.lesson_id) : undefined;
    const modId = lesson?.module_id ?? r.module_id ?? null;
    const mod = modId ? modules.get(modId) : undefined;
    const unit = mod ? units.get(mod.unit_id) : undefined;
    const year = unit ? years.get(unit.year_id) : undefined;
    const facultyId = year?.faculty_id ?? null;
    const parts = [facultyId ? facs.get(facultyId) : null, year?.label, mod?.title, lesson?.title].filter(Boolean);
    out.set(r.id, { facultyId, place: parts.join(" · ") || "Unknown place" });
  }
  return out;
}

/** Questions awaiting review (inactive, not yet reviewed) that this reviewer may see. */
export async function getPendingQuestions(scope: ReviewScope): Promise<PendingQuestion[]> {
  if (scope !== "all" && scope.length === 0) return [];
  const db = adminDb();

  const { data } = await db
    .from("qcm_questions")
    .select("id, question_text, explanation, difficulty, created_by, created_at, lesson_id, module_id")
    .eq("is_active", false)
    .is("reviewed_at", null)
    .order("created_at", { ascending: true });

  const all = (data ?? []) as {
    id: string;
    question_text: string;
    explanation: string | null;
    difficulty: string;
    created_by: string | null;
    created_at: string;
    lesson_id: string | null;
    module_id: string | null;
  }[];

  const places = await questionPlaces(all);
  const rows = all.filter((r) => inScope(scope, places.get(r.id)?.facultyId ?? null));
  if (rows.length === 0) return [];

  const authorIds = [...new Set(rows.map((r) => r.created_by).filter(Boolean))] as string[];
  const authors = new Map<string, string>();
  if (authorIds.length) {
    const { data: us } = await db.from("users").select("id, full_name, email").in("id", authorIds);
    for (const u of (us ?? []) as { id: string; full_name: string | null; email: string | null }[]) {
      authors.set(u.id, u.full_name || u.email || "Moderator");
    }
  }

  const options = new Map<string, { text: string; isCorrect: boolean }[]>();
  const ids = rows.map((r) => r.id);
  for (let i = 0; i < ids.length; i += 200) {
    const { data: opts } = await db
      .from("qcm_options")
      .select("question_id, option_text, is_correct, sort_order")
      .in("question_id", ids.slice(i, i + 200))
      .order("sort_order", { ascending: true });
    for (const o of (opts ?? []) as { question_id: string; option_text: string; is_correct: boolean }[]) {
      const list = options.get(o.question_id) ?? [];
      list.push({ text: o.option_text, isCorrect: o.is_correct });
      options.set(o.question_id, list);
    }
  }

  return rows.map((r) => ({
    id: r.id,
    questionText: r.question_text,
    explanation: r.explanation,
    difficulty: r.difficulty,
    authorName: (r.created_by && authors.get(r.created_by)) || "Moderator",
    options: options.get(r.id) ?? [],
    createdAt: r.created_at,
    facultyId: places.get(r.id)?.facultyId ?? null,
    place: places.get(r.id)?.place ?? "Unknown place",
  }));
}

/** Number of questions waiting for this reviewer (for the admin home badge). */
export async function countPendingQuestions(scope: ReviewScope): Promise<number> {
  if (scope !== "all" && scope.length === 0) return 0;
  const db = adminDb();
  if (scope === "all") {
    const { count } = await db
      .from("qcm_questions")
      .select("id", { count: "exact", head: true })
      .eq("is_active", false)
      .is("reviewed_at", null);
    return count ?? 0;
  }
  const { data } = await db
    .from("qcm_questions")
    .select("id, lesson_id, module_id")
    .eq("is_active", false)
    .is("reviewed_at", null);
  const rows = (data ?? []) as { id: string; lesson_id: string | null; module_id: string | null }[];
  const places = await questionPlaces(rows);
  return rows.filter((r) => inScope(scope, places.get(r.id)?.facultyId ?? null)).length;
}
