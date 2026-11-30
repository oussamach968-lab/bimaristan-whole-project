"use server";

import { revalidatePath } from "next/cache";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";
import { inScope, questionPlaces, reviewScopeFor } from "@/lib/qcm-review-loader";

/**
 * May this user publish straight away (skip review) in this lesson?
 * Super admin: always. Admin: only in the faculties they are responsible for;
 * elsewhere their questions wait for that faculty's review, like a mod's.
 */
async function canPublishDirectly(
  auth: { userId: string; role: string },
  lessonId: string | null,
  moduleId: string | null
): Promise<boolean> {
  if (auth.role === "super_admin") return true;
  if (auth.role !== "admin") return false;
  const scope = await reviewScopeFor({ id: auth.userId, role: auth.role });
  const places = await questionPlaces([{ id: "q", lesson_id: lessonId, module_id: moduleId }]);
  return inScope(scope, places.get("q")?.facultyId ?? null);
}

async function modMayEdit(userId: string, questionId: string): Promise<boolean> {
  const { data } = await createAdminClient().from("qcm_questions").select("created_by").eq("id", questionId).maybeSingle();
  if ((data as { created_by: string | null } | null)?.created_by === userId) return true;
  const supabase = await createClient();
  const { data: ok } = await (supabase as unknown as { rpc: (f: string, a: Record<string, unknown>) => Promise<{ data: unknown }> }).rpc("can_fix_question", { p_question: questionId });
  return ok === true;
}

export type ActionResult = { ok: true; id?: string; published?: boolean } | { ok: false; error: string };

/** Allowed creators: super_admin, admin, or an approved mod. */
async function assertCanCreate(): Promise<
  { ok: true; userId: string; role: string } | { ok: false; error: string }
> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "You must be signed in." };
  const role = me.role;
  if (role === "super_admin" || role === "admin") return { ok: true, userId: me.id, role };
  if (role === "mod") {
    // approved mods only (status active)
    if (me.status === "active") return { ok: true, userId: me.id, role };
    return { ok: false, error: "Your moderator account is not approved yet." };
  }
  return { ok: false, error: "You don't have permission to create QCM content." };
}

export async function createFaculty(formData: FormData): Promise<ActionResult> {
  const auth = await assertCanCreate();
  if (!auth.ok) return auth;
  const name = String(formData.get("title") ?? "").trim();
  if (!name) return { ok: false, error: "Faculty name is required." };

  const supabase = await createClient();
  const { data, error } = await (supabase as unknown as {
    from: (t: string) => {
      insert: (v: Record<string, unknown>) => {
        select: (c: string) => { single: <T>() => Promise<{ data: T | null; error: { message: string } | null }> };
      };
    };
  })
    .from("qcm_faculties")
    .insert({ name, created_by: auth.userId })
    .select("id")
    .single<{ id: string }>();

  if (error) return { ok: false, error: error.message };
  revalidatePath("/dashboard/admin/qcm");
  return { ok: true, id: data?.id };
}

export async function createYear(
  facultyId: string,
  formData: FormData
): Promise<ActionResult> {
  const auth = await assertCanCreate();
  if (!auth.ok) return auth;
  const label = String(formData.get("title") ?? "").trim();
  const numRaw = String(formData.get("study_year") ?? "").trim();
  if (!label) return { ok: false, error: "Year label is required." };

  const supabase = await createClient();
  const { data, error } = await (supabase as unknown as {
    from: (t: string) => {
      insert: (v: Record<string, unknown>) => {
        select: (c: string) => { single: <T>() => Promise<{ data: T | null; error: { message: string } | null }> };
      };
    };
  })
    .from("qcm_years")
    .insert({
      faculty_id: facultyId,
      label,
      year_number: numRaw ? Number(numRaw) : null,
      created_by: auth.userId,
    })
    .select("id")
    .single<{ id: string }>();

  if (error) return { ok: false, error: error.message };
  revalidatePath(`/dashboard/admin/qcm/faculty/${facultyId}`);
  return { ok: true, id: data?.id };
}

export async function createUnit(
  yearId: string,
  formData: FormData
): Promise<ActionResult> {
  const auth = await assertCanCreate();
  if (!auth.ok) return auth;

  const title = String(formData.get("title") ?? "").trim();
  const yearRaw = String(formData.get("study_year") ?? "").trim();
  if (!title) return { ok: false, error: "Unit title is required." };

  const supabase = await createClient();
  const { data, error } = await (supabase as unknown as {
    from: (t: string) => {
      insert: (v: Record<string, unknown>) => {
        select: (c: string) => { single: <T>() => Promise<{ data: T | null; error: { message: string } | null }> };
      };
    };
  })
    .from("qcm_units")
    .insert({
      title,
      year_id: yearId,
      study_year: yearRaw ? Number(yearRaw) : null,
      created_by: auth.userId,
    })
    .select("id")
    .single<{ id: string }>();

  if (error) return { ok: false, error: error.message };
  revalidatePath(`/dashboard/admin/qcm/faculty`);
  return { ok: true, id: data?.id };
}

export async function createSpecialty(
  unitId: string,
  formData: FormData
): Promise<ActionResult> {
  const auth = await assertCanCreate();
  if (!auth.ok) return auth;

  const title = String(formData.get("title") ?? "").trim();
  if (!title) return { ok: false, error: "Specialty title is required." };

  // qcm_modules has more required columns historically; use admin client so we
  // can set what's needed without RLS friction, but still attribute to creator.
  const admin = createAdminClient();
  const { data, error } = await (admin as unknown as {
    from: (t: string) => {
      insert: (v: Record<string, unknown>) => {
        select: (c: string) => { single: <T>() => Promise<{ data: T | null; error: { message: string } | null }> };
      };
    };
  })
    .from("qcm_modules")
    .insert({
      title,
      unit_id: unitId,
      is_active: true,
      created_by: auth.userId,
    })
    .select("id")
    .single<{ id: string }>();

  if (error) return { ok: false, error: error.message };
  revalidatePath(`/dashboard/admin/qcm/unit/${unitId}`);
  return { ok: true, id: data?.id };
}

export async function createLesson(
  unitId: string,
  specialtyId: string,
  formData: FormData
): Promise<ActionResult> {
  const auth = await assertCanCreate();
  if (!auth.ok) return auth;

  const title = String(formData.get("title") ?? "").trim();
  if (!title) return { ok: false, error: "Lesson title is required." };

  const supabase = await createClient();
  const { data, error } = await (supabase as unknown as {
    from: (t: string) => {
      insert: (v: Record<string, unknown>) => {
        select: (c: string) => { single: <T>() => Promise<{ data: T | null; error: { message: string } | null }> };
      };
    };
  })
    .from("qcm_lessons")
    .insert({
      title,
      module_id: specialtyId,
      created_by: auth.userId,
    })
    .select("id")
    .single<{ id: string }>();

  if (error) return { ok: false, error: error.message };
  revalidatePath(`/dashboard/admin/qcm/unit/${unitId}/specialty/${specialtyId}`);
  return { ok: true, id: data?.id };
}

/**
 * Create a question with exactly 5 options (A–E). `correct` is an array of
 * indices (0–4) that are correct. At least one correct option required.
 */
export async function createQuestion(
  unitId: string,
  specialtyId: string,
  lessonId: string,
  payload: {
    questionText: string;
    explanation: string;
    difficulty: string;
    options: string[]; // length 5
    correct: number[]; // indices into options
    examYear?: string;
    sessionType?: "regular" | "rattrapage";
    imageUrl?: string;
    questionTextEn?: string;
    explanationEn?: string;
    optionsEn?: string[];
  }
): Promise<ActionResult> {
  const auth = await assertCanCreate();
  if (!auth.ok) return auth;

  const { questionText, explanation, difficulty, options, correct, examYear, sessionType, imageUrl, questionTextEn, explanationEn, optionsEn } = payload;
  if (!questionText.trim()) return { ok: false, error: "Question text is required." };
  if (options.length !== 5 || options.some((o) => !o.trim()))
    return { ok: false, error: "All 5 options (A–E) must be filled in." };
  if (correct.length === 0)
    return { ok: false, error: "Mark at least one correct answer." };

  const admin = createAdminClient();
  const db = admin as unknown as {
    from: (t: string) => {
      insert: (v: unknown) => {
        select: (c: string) => { single: <T>() => Promise<{ data: T | null; error: { message: string } | null }> };
      } & Promise<{ error: { message: string } | null }>;
    };
  };

  // Mods submit questions for review (pending). Admins/super-admins publish
  // directly (auto-reviewed).
  const isAdmin = await canPublishDirectly(auth, lessonId ?? null, specialtyId ?? null);

  const { data: q, error: qErr } = await db
    .from("qcm_questions")
    .insert({
      lesson_id: lessonId,
      module_id: specialtyId,
      question_text: questionText.trim(),
      explanation: explanation.trim() || null,
      question_text_en: questionTextEn?.trim() || null,
      explanation_en: explanationEn?.trim() || null,
      difficulty: difficulty || "medium",
      exam_year: examYear?.trim() || null,
      session_type: sessionType || null,
      image_url: imageUrl || null,
      is_active: isAdmin,
      created_by: auth.userId,
      ...(isAdmin
        ? { reviewed_by: auth.userId, reviewed_at: new Date().toISOString() }
        : {}),
    })
    .select("id")
    .single<{ id: string }>();

  if (qErr || !q) return { ok: false, error: qErr?.message ?? "Could not create question." };

  const optionRows = options.map((text, i) => ({
    question_id: q.id,
    option_text: text.trim(),
    is_correct: correct.includes(i),
    sort_order: i + 1,
    option_text_en: optionsEn?.[i]?.trim() || null,
  }));
  const { error: oErr } = await db.from("qcm_options").insert(optionRows);
  if (oErr) return { ok: false, error: oErr.message };

  revalidatePath(
    `/dashboard/admin/qcm/unit/${unitId}/specialty/${specialtyId}/lesson/${lessonId}`
  );
  return { ok: true, id: q.id, published: isAdmin };
}

/* ------------------------------ Edit question ----------------------------- */

/**
 * Update an existing question's text/explanation/difficulty and replace its
 * options. Staff only (same gate as create). Options are deleted + reinserted
 * so edits to wording/correctness/order are applied cleanly.
 */
export async function updateQuestion(
  questionId: string,
  payload: {
    questionText: string;
    explanation: string;
    difficulty: string;
    options: string[];
    correct: number[];
    imageUrl?: string;
    questionTextEn?: string;
    explanationEn?: string;
    optionsEn?: string[];
  }
): Promise<ActionResult> {
  const auth = await assertCanCreate();
  if (!auth.ok) return { ok: false, error: auth.error };
  // A moderator edits their own questions, or (to fix reports) the questions of the faculties they moderate.
  // Faculty admins too: their own questions, or the questions of the faculties they are responsible for.
  if (auth.role === "mod" || auth.role === "admin") {
    const allowed = await modMayEdit(auth.userId, questionId);
    if (!allowed) return { ok: false, error: "You can only edit your own questions or the questions of your faculty." };
  }

  const text = payload.questionText.trim();
  if (!text) return { ok: false, error: "Question text is required." };
  // Keep each option's original position so its English text and correct flag stay attached to it.
  const kept = payload.options.map((o, idx) => ({ t: o.trim(), idx })).filter((k) => k.t);
  const opts = kept.map((k) => k.t);
  if (opts.length < 2) return { ok: false, error: "Add at least two options." };
  if (!kept.some((k) => payload.correct.includes(k.idx)))
    return { ok: false, error: "Mark at least one correct option." };

  // Permission is checked above; the database's own rules only let the author of an
  // unpublished question change it, so the write goes through the server key.
  const supabase = createAdminClient();
  const db = supabase as unknown as {
    from: (t: string) => {
      update: (v: Record<string, unknown>) => { eq: (k: string, val: string) => Promise<{ error: { message: string } | null }> };
      delete: () => { eq: (k: string, val: string) => Promise<{ error: { message: string } | null }> };
      insert: (v: unknown) => Promise<{ error: { message: string } | null }>;
    };
  };

  // 1. Update the question fields.
  const { error: qErr } = await db
    .from("qcm_questions")
    .update({
      question_text: text,
      explanation: payload.explanation.trim() || null,
      difficulty: payload.difficulty || "medium",
      image_url: payload.imageUrl ?? null,
      question_text_en: payload.questionTextEn?.trim() || null,
      explanation_en: payload.explanationEn?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", questionId);
  if (qErr) return { ok: false, error: qErr.message };

  // 2. Replace options.
  const { error: delErr } = await db.from("qcm_options").delete().eq("question_id", questionId);
  if (delErr) return { ok: false, error: delErr.message };

  const optionRows = kept.map((k, j) => ({
    question_id: questionId,
    option_text: k.t,
    is_correct: payload.correct.includes(k.idx),
    sort_order: j + 1,
    option_text_en: payload.optionsEn?.[k.idx]?.trim() || null,
  }));
  const { error: oErr } = await db.from("qcm_options").insert(optionRows);
  if (oErr) return { ok: false, error: oErr.message };

  revalidatePath("/dashboard/admin/qcm");
  return { ok: true };
}

/** Reorder years by saving a new sort_order for each id in the given sequence. */
export async function reorderYears(
  orderedIds: string[]
): Promise<ActionResult> {
  const auth = await assertCanCreate();
  if (!auth.ok) return auth;

  const admin = createAdminClient();
  const db = admin as unknown as {
    from: (t: string) => {
      update: (v: Record<string, unknown>) => {
        eq: (k: string, v: string) => Promise<{ error: { message: string } | null }>;
      };
    };
  };

  for (let i = 0; i < orderedIds.length; i++) {
    const { error } = await db
      .from("qcm_years")
      .update({ sort_order: i })
      .eq("id", orderedIds[i]);
    if (error) return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard/admin/qcm", "layout");
  return { ok: true };
}

/** Delete a question and all its options. */
export async function deleteQuestion(
  questionId: string
): Promise<ActionResult> {
  const auth = await assertCanCreate();
  if (!auth.ok) return auth;

  const admin = createAdminClient();
  const db = admin as unknown as {
    from: (t: string) => {
      delete: () => {
        eq: (k: string, v: string) => Promise<{ error: { message: string } | null }>;
      };
    };
  };

  // Delete options first (FK constraint), then the question.
  await db.from("qcm_options").delete().eq("question_id", questionId);
  const { error } = await db.from("qcm_questions").delete().eq("id", questionId);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/dashboard/admin/qcm", "layout");
  return { ok: true };
}

/** Return the distinct exam years used in a lesson (for the autocomplete). */
export async function getExamYearsForLesson(
  lessonId: string
): Promise<string[]> {
  const admin = createAdminClient();
  const { data } = await (admin as unknown as {
    from: (t: string) => {
      select: (c: string) => {
        eq: (k: string, v: string) => {
          not: (k: string, op: string, v: unknown) => {
            order: (c: string, o: { ascending: boolean }) => Promise<{ data: unknown }>;
          };
        };
      };
    };
  })
    .from("qcm_questions")
    .select("exam_year")
    .eq("lesson_id", lessonId)
    .not("exam_year", "is", null)
    .order("exam_year", { ascending: false });

  const years = (data ?? []) as { exam_year: string }[];
  // Distinct, sorted newest first.
  return [...new Set(years.map((r) => r.exam_year))];
}

/* --------------------------- Bulk import questions ------------------------- */

export type BulkQuestionInput = {
  questionText: string;
  explanation: string; // plain text (converted to safe HTML here)
  options: string[]; // length 5
  correct: number[];
  /** Per-question year / session; when missing the defaults of the call are used */
  examYear?: string | null;
  sessionType?: "regular" | "rattrapage" | null;
  questionTextEn?: string;
  explanationEn?: string;
  optionsEn?: string[];
};

/**
 * Create many questions in one go (max 50 per call; the page sends several
 * calls for bigger imports). Same permissions as createQuestion: admins publish
 * directly, approved mods submit for review. All-or-nothing per call.
 */
export async function bulkCreateQuestions(
  unitId: string,
  specialtyId: string,
  lessonId: string,
  defaults: {
    difficulty: string;
    examYear?: string;
    sessionType?: "regular" | "rattrapage";
  },
  items: BulkQuestionInput[]
): Promise<{ ok: true; created: number; published: boolean } | { ok: false; error: string }> {
  const auth = await assertCanCreate();
  if (!auth.ok) return auth;
  if (!Array.isArray(items) || items.length === 0) return { ok: false, error: "Nothing to import." };
  if (items.length > 50) return { ok: false, error: "Too many questions in one go (maximum 50)." };

  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");

  for (let n = 0; n < items.length; n++) {
    const it = items[n];
    const label = `Question ${n + 1}`;
    if (!it.questionText?.trim()) return { ok: false, error: `${label}: the question text is empty.` };
    if (it.questionText.length > 5000) return { ok: false, error: `${label}: the question is too long.` };
    if (!Array.isArray(it.options) || it.options.length !== 5 || it.options.some((o) => !o?.trim()))
      return { ok: false, error: `${label}: all 5 options (A–E) are needed.` };
    if (!Array.isArray(it.correct) || it.correct.length === 0 || it.correct.some((c) => !Number.isInteger(c) || c < 0 || c > 4))
      return { ok: false, error: `${label}: no valid correct answer.` };
    if (it.examYear && !/^\d{4}$/.test(it.examYear.trim()))
      return { ok: false, error: `${label}: the exam year must be 4 digits, like 2026.` };
  }
  const difficulty = ["easy", "medium", "hard"].includes(defaults.difficulty) ? defaults.difficulty : "medium";
  const examYear = defaults.examYear?.trim() || null;
  if (examYear && examYear.length > 4) return { ok: false, error: "The exam year must be 4 digits, like 2026." };
  const sessionType = defaults.sessionType === "rattrapage" ? "rattrapage" : defaults.sessionType === "regular" ? "regular" : null;

  const admin = createAdminClient();
  const db = admin as unknown as {
    from: (t: string) => {
      insert: (v: unknown) => {
        select: (c: string) => Promise<{ data: { id: string }[] | null; error: { message: string } | null }>;
      } & Promise<{ error: { message: string } | null }>;
      delete: () => { in: (c: string, v: string[]) => Promise<unknown> };
    };
  };
  const isAdmin = await canPublishDirectly(auth, lessonId ?? null, specialtyId ?? null);
  const nowIso = new Date().toISOString();
  // Distinct, increasing created_at so the questions keep the order of the pasted text.
  const t0 = Date.now();

  const qRows = items.map((it, i) => ({
    lesson_id: lessonId,
    module_id: specialtyId,
    question_text: it.questionText.trim(),
    question_text_en: it.questionTextEn?.trim() || null,
    explanation: it.explanation?.trim() ? esc(it.explanation.trim()) : null,
    explanation_en: it.explanationEn?.trim() ? esc(it.explanationEn.trim()) : null,
    difficulty,
    exam_year: it.examYear?.trim() || examYear,
    session_type: it.sessionType === "rattrapage" || it.sessionType === "regular" ? it.sessionType : sessionType,
    is_active: isAdmin,
    created_by: auth.userId,
    created_at: new Date(t0 + i * 5).toISOString(),
    ...(isAdmin ? { reviewed_by: auth.userId, reviewed_at: nowIso } : {}),
  }));

  const { data: created, error: qErr } = await db.from("qcm_questions").insert(qRows).select("id");
  if (qErr || !created || created.length !== items.length)
    return { ok: false, error: qErr?.message ?? "Could not create the questions." };

  const oRows = created.flatMap((q, n) =>
    items[n].options.map((text, i) => ({
      question_id: q.id,
      option_text: text.trim(),
      is_correct: items[n].correct.includes(i),
      sort_order: i + 1,
      option_text_en: items[n].optionsEn?.[i]?.trim() || null,
    }))
  );
  const { error: oErr } = await db.from("qcm_options").insert(oRows);
  if (oErr) {
    // roll back this batch so we never leave questions without options
    await db.from("qcm_questions").delete().in("id", created.map((q) => q.id));
    return { ok: false, error: oErr.message };
  }

  revalidatePath(`/dashboard/admin/qcm/unit/${unitId}/specialty/${specialtyId}/lesson/${lessonId}`);
  return { ok: true, created: created.length, published: isAdmin };
}

// ───────────────────────── Edit / delete specialties and lessons ─────────────────────────

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type UpdDb = {
  from: (t: string) => {
    update: (v: Record<string, unknown>) => {
      eq: (k: string, v: string) => Promise<{ error: { message: string } | null }>;
    };
  };
};

function cleanTitle(raw: string, what: string): { ok: true; title: string } | { ok: false; error: string } {
  const title = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!title) return { ok: false, error: `${what} name can't be empty.` };
  if (title.length > 200) return { ok: false, error: `${what} name is too long (200 letters at most).` };
  return { ok: true, title };
}

async function renameRow(table: "qcm_modules" | "qcm_lessons", id: string, raw: string, what: string): Promise<ActionResult> {
  const auth = await assertCanCreate();
  if (!auth.ok) return auth;
  if (!UUID_RE.test(id)) return { ok: false, error: `${what} not found.` };
  const t = cleanTitle(raw, what);
  if (!t.ok) return t;
  const db = createAdminClient() as unknown as UpdDb;
  const { error } = await db.from(table).update({ title: t.title }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/dashboard/admin/qcm", "layout");
  return { ok: true, id };
}

export async function renameSpecialty(specialtyId: string, title: string): Promise<ActionResult> {
  return renameRow("qcm_modules", specialtyId, title, "Specialty");
}

export async function renameLesson(lessonId: string, title: string): Promise<ActionResult> {
  return renameRow("qcm_lessons", lessonId, title, "Lesson");
}

/** Save the order of the lessons of one specialty (students see them in this order). */
export async function reorderLessons(specialtyId: string, orderedIds: string[]): Promise<ActionResult> {
  const auth = await assertCanCreate();
  if (!auth.ok) return auth;
  if (!UUID_RE.test(specialtyId)) return { ok: false, error: "Specialty not found." };
  const ids = Array.from(new Set((Array.isArray(orderedIds) ? orderedIds : []).filter((x) => typeof x === "string" && UUID_RE.test(x))));
  if (ids.length === 0) return { ok: false, error: "Nothing to reorder." };

  const admin = createAdminClient();
  // Only lessons that really belong to this specialty are touched.
  const { data } = await (admin as unknown as {
    from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => Promise<{ data: { id: string }[] | null }> } };
  })
    .from("qcm_lessons")
    .select("id")
    .eq("module_id", specialtyId);
  const mine = new Set((data ?? []).map((r) => r.id));
  const seq = ids.filter((id) => mine.has(id));
  // Lessons that were not in the list (e.g. added meanwhile) keep their place after the ones sent.
  const rest = Array.from(mine).filter((id) => !seq.includes(id));
  const full = [...seq, ...rest];

  const db = admin as unknown as UpdDb;
  for (let i = 0; i < full.length; i++) {
    const { error } = await db.from("qcm_lessons").update({ sort_order: i }).eq("id", full[i]);
    if (error) return { ok: false, error: error.message };
  }
  revalidatePath("/dashboard/admin/qcm", "layout");
  return { ok: true };
}

type DeleteOutcome = { ok: true; lessons: number; questions: number } | { ok: false; error: string };

async function deleteContent(args: { p_module_id: string | null; p_lesson_id: string | null }, what: string): Promise<DeleteOutcome> {
  const auth = await assertCanCreate();
  if (!auth.ok) return auth;
  const id = args.p_lesson_id ?? args.p_module_id ?? "";
  if (!UUID_RE.test(id)) return { ok: false, error: `${what} not found.` };

  const db = createAdminClient() as unknown as {
    rpc: (fn: string, a: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
  };
  const { data, error } = await db.rpc("qcm_delete_content", args);
  if (error) {
    if (/qcm_delete_content/.test(error.message) && /(does not exist|schema cache|Could not find)/i.test(error.message)) {
      return { ok: false, error: "Delete isn't switched on yet: run the file 0053_delete_specialty_lesson.sql in Supabase first." };
    }
    return { ok: false, error: error.message };
  }
  const r = (data ?? {}) as { ok?: boolean; reason?: string; answered?: number; lessons?: number; questions?: number };
  if (!r.ok) {
    if (r.reason === "answered") {
      const n = r.answered ?? 0;
      return {
        ok: false,
        error: `Not deleted: students have already answered ${n} question${n === 1 ? "" : "s"} in it, and deleting would erase their results. Delete or move those questions one by one instead, or just leave it.`,
      };
    }
    return { ok: false, error: `${what} not found.` };
  }
  revalidatePath("/dashboard/admin/qcm", "layout");
  return { ok: true, lessons: r.lessons ?? 0, questions: r.questions ?? 0 };
}

export async function deleteLesson(lessonId: string): Promise<DeleteOutcome> {
  return deleteContent({ p_module_id: null, p_lesson_id: lessonId }, "Lesson");
}

export async function deleteSpecialty(specialtyId: string): Promise<DeleteOutcome> {
  return deleteContent({ p_module_id: specialtyId, p_lesson_id: null }, "Specialty");
}
