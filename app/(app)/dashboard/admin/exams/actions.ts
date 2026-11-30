"use server";

import { revalidatePath } from "next/cache";

import type { CatalogItem, CustomOptionDraft, ExamStatus, ResultsRelease, SelectionMode } from "@/lib/exam-types";
import { isUuid } from "@/lib/leaderboard-types";
import { getAppUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { staffFaculties } from "@/lib/staff-scope";

type DbError = { code?: string; message: string } | null;
type Db = {
  from: (t: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
  rpc: (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: DbError }>;
};
type Ok<T = object> = ({ ok: true } & T) | { ok: false; error: string };

/**
 * Super admin: every exam. Admins and moderators: the exams of the faculties they
 * look after ("Faculty responsibles" page). Checked here and again inside every
 * database function (exam_in_scope / exam_staff_any). Students never reach these.
 */
async function adminDb(): Promise<{ ok: true; db: Db; scope: "all" | string[] } | { ok: false; error: string }> {
  const me = await getAppUser();
  if (!me || !["super_admin", "admin", "mod"].includes(me.role)) {
    return { ok: false, error: "You don't have permission to manage exams." };
  }
  const scope = await staffFaculties(me);
  if (scope !== "all" && scope.length === 0) {
    return { ok: false, error: "You are not responsible for a faculty yet, so you can't manage exams." };
  }
  return { ok: true, db: (await createClient()) as unknown as Db, scope };
}

function refresh(examId?: string) {
  revalidatePath("/dashboard/admin/exams");
  revalidatePath("/dashboard/exams");
  if (examId) {
    revalidatePath(`/dashboard/admin/exams/${examId}`);
    revalidatePath(`/dashboard/admin/exams/${examId}/results`);
  }
}

/* ------------------------------ save ------------------------------ */
export type SaveExamInput = {
  id: string | null;
  title: string;
  description: string;
  instructions: string;
  durationMinutes: number;
  startsAt: string | null; // ISO
  endsAt: string | null; // ISO
  selectionMode: SelectionMode;
  questionCount: number | null;
  allowReview: boolean;
  resultsRelease: ResultsRelease;
  maxAttempts: number;
  /** null = leave untouched (used once an exam has attempts). */
  groupIds: string[] | null;
  /** Ordered question list (bank picks + own questions). null = leave untouched. */
  items: SaveItem[] | null;
  moduleIds: string[] | null;
};

export type SaveItem =
  | { kind: "bank"; id: string }
  | { kind: "custom"; text: string; explanation: string; options: CustomOptionDraft[] };

const isIso = (v: unknown): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v));
function cleanItems(v: unknown, mode: SelectionMode): { ok: true; items: SaveItem[] | null } | { ok: false; error: string } {
  if (v === null) return { ok: true, items: null };
  if (!Array.isArray(v) || v.length > 500) return { ok: false, error: "Invalid questions." };
  const out: SaveItem[] = [];
  let n = 0;
  for (const raw of v as unknown[]) {
    n++;
    const it = raw as Record<string, unknown>;
    if (it?.kind === "bank") {
      if (!isUuid(it.id)) return { ok: false, error: "Invalid questions." };
      if (mode === "fixed") out.push({ kind: "bank", id: it.id as string }); // random exams draw from modules instead
    } else if (it?.kind === "custom") {
      const text = typeof it.text === "string" ? it.text.trim() : "";
      const explanation = typeof it.explanation === "string" ? it.explanation.trim() : "";
      const opts = Array.isArray(it.options) ? (it.options as Record<string, unknown>[]) : [];
      const options = opts
        .map((o) => ({ text: typeof o?.text === "string" ? o.text.trim() : "", correct: o?.correct === true }))
        .filter((o) => o.text !== "");
      if (text === "" || text.length > 2000) return { ok: false, error: `Your question ${n} needs text (up to 2000 characters).` };
      if (explanation.length > 4000) return { ok: false, error: `The explanation of your question ${n} is too long.` };
      if (options.length < 2 || options.length > 8) return { ok: false, error: `Your question ${n} needs between 2 and 8 answer options.` };
      if (options.some((o) => o.text.length > 500)) return { ok: false, error: `An answer option of your question ${n} is too long (500 characters max).` };
      if (!options.some((o) => o.correct)) return { ok: false, error: `Your question ${n} needs at least one correct answer.` };
      out.push({ kind: "custom", text, explanation, options });
    } else {
      return { ok: false, error: "Invalid questions." };
    }
  }
  return { ok: true, items: out };
}

const idList = (v: unknown): string[] | null | undefined =>
  v === null ? null : Array.isArray(v) && v.length <= 500 && v.every(isUuid) ? (v as string[]) : undefined;

export async function saveExam(input: SaveExamInput): Promise<Ok<{ id: string }>> {
  const a = await adminDb();
  if (!a.ok) return a;

  if (input.id !== null && !isUuid(input.id)) return { ok: false, error: "Invalid exam." };
  if (typeof input.title !== "string" || input.title.trim() === "" || input.title.length > 200) {
    return { ok: false, error: "Enter a title (up to 200 characters)." };
  }
  if (!Number.isInteger(input.durationMinutes) || input.durationMinutes < 1 || input.durationMinutes > 600) {
    return { ok: false, error: "Duration must be between 1 and 600 minutes." };
  }
  if (input.selectionMode !== "fixed" && input.selectionMode !== "random") {
    return { ok: false, error: "Choose fixed or random questions." };
  }
  if (input.selectionMode === "random") {
    if (!Number.isInteger(input.questionCount) || (input.questionCount as number) < 1 || (input.questionCount as number) > 300) {
      return { ok: false, error: "Enter how many questions to draw (1–300)." };
    }
  }
  if (input.resultsRelease !== "immediately" && input.resultsRelease !== "after_close") {
    return { ok: false, error: "Choose when results are shown." };
  }
  if (!Number.isInteger(input.maxAttempts) || input.maxAttempts < 1 || input.maxAttempts > 10) {
    return { ok: false, error: "Attempts per student must be between 1 and 10." };
  }
  if ((input.startsAt !== null && !isIso(input.startsAt)) || (input.endsAt !== null && !isIso(input.endsAt))) {
    return { ok: false, error: "Enter valid dates." };
  }
  if (input.startsAt && input.endsAt && Date.parse(input.endsAt) <= Date.parse(input.startsAt)) {
    return { ok: false, error: "The closing date must be after the opening date." };
  }
  const groups = idList(input.groupIds);
  const modules = idList(input.moduleIds);
  if (groups === undefined || modules === undefined) {
    return { ok: false, error: "Invalid selection." };
  }
  const cleaned = cleanItems(input.items, input.selectionMode);
  if (!cleaned.ok) return cleaned;

  const { data, error } = await a.db.rpc("exam_admin_save", {
    p_id: input.id,
    p_fields: {
      title: input.title.trim(),
      description: input.description.slice(0, 2000),
      instructions: input.instructions.slice(0, 8000),
      duration_minutes: input.durationMinutes,
      starts_at: input.startsAt ?? "",
      ends_at: input.endsAt ?? "",
      selection_mode: input.selectionMode,
      question_count: input.selectionMode === "random" ? input.questionCount : "",
      allow_review: input.allowReview,
      results_release: input.resultsRelease,
      max_attempts: input.maxAttempts,
    },
    p_groups: groups,
    p_items: cleaned.items,
    p_modules: input.selectionMode === "random" ? modules : modules === null ? null : [],
  });
  if (error) {
    console.error("[exams] save failed:", error.message);
    return { ok: false, error: "Couldn't save. Please try again." };
  }
  const res = (data ?? {}) as { status?: string; id?: string; message?: string };
  if (res.status === "ok" && res.id) {
    refresh(res.id);
    return { ok: true, id: res.id };
  }
  if (res.status === "invalid") return { ok: false, error: res.message ?? "Some values are not valid." };
  if (res.status === "not_found") return { ok: false, error: "This exam no longer exists." };
  return { ok: false, error: "Couldn't save. Please try again." };
}

/* ------------------------------ status ------------------------------ */
const STATUSES: ExamStatus[] = ["draft", "published", "closed", "archived"];

export async function setExamStatus(examId: string, status: ExamStatus): Promise<Ok> {
  const a = await adminDb();
  if (!a.ok) return a;
  if (!isUuid(examId) || !STATUSES.includes(status)) return { ok: false, error: "Invalid request." };
  const { data: res, error } = await a.db.rpc("exam_admin_set_status", { p_exam_id: examId, p_status: status });
  if (!error && (res as { status?: string } | null)?.status === "not_found") return { ok: false, error: "This exam no longer exists." };
  if (error) {
    if (error.code === "23514") return { ok: false, error: error.message };
    if (error.code === "42501") return { ok: false, error: "You don't have permission to do that." };
    console.error("[exams] status failed:", error.message);
    return { ok: false, error: "Couldn't change the status. Please try again." };
  }
  refresh(examId);
  return { ok: true };
}

export async function deleteExam(examId: string): Promise<Ok> {
  const a = await adminDb();
  if (!a.ok) return a;
  if (!isUuid(examId)) return { ok: false, error: "Invalid request." };
  const { error } = await a.db.rpc("exam_admin_delete", { p_exam_id: examId });
  if (error) {
    if (error.code === "42501") return { ok: false, error: "You don't have permission to do that." };
    if (error.code === "23503") {
      return { ok: false, error: "This exam has student attempts, so it can't be deleted. Archive it instead." };
    }
    console.error("[exams] delete failed:", error.message);
    return { ok: false, error: "Couldn't delete. Please try again." };
  }
  refresh();
  return { ok: true };
}

/* ------------------------------ password ------------------------------ */
export async function setExamPassword(examId: string, password: string | null): Promise<Ok<{ hasPassword: boolean }>> {
  const a = await adminDb();
  if (!a.ok) return a;
  if (!isUuid(examId)) return { ok: false, error: "Invalid request." };
  if (password !== null && (typeof password !== "string" || password.length > 100)) {
    return { ok: false, error: "Use 4 to 100 characters." };
  }
  const { data, error } = await a.db.rpc("exam_set_password", { p_exam_id: examId, p_password: password });
  if (error) {
    console.error("[exams] password failed:", error.message);
    return { ok: false, error: "Couldn't save the password. Please try again." };
  }
  const res = (data ?? {}) as { status?: string; has_password?: boolean; message?: string };
  if (res.status === "ok") {
    refresh(examId);
    return { ok: true, hasPassword: res.has_password === true };
  }
  return { ok: false, error: res.message ?? "Couldn't save the password." };
}

export async function allowRetake(examId: string, userId: string): Promise<Ok> {
  const a = await adminDb();
  if (!a.ok) return a;
  if (!isUuid(examId) || !isUuid(userId)) return { ok: false, error: "Invalid request." };
  const { data, error } = await a.db.rpc("exam_allow_retake", { p_exam_id: examId, p_user_id: userId });
  if (error) {
    console.error("[exams] retake failed:", error.message);
    return { ok: false, error: "Couldn't allow another attempt. Please try again." };
  }
  if ((data as { status?: string } | null)?.status !== "ok") return { ok: false, error: "That student wasn't found." };
  refresh(examId);
  return { ok: true };
}

/* ------------------------------ catalog browser ------------------------------ */
export type CatalogKind = "faculty" | "year" | "unit" | "module" | "lesson" | "question";

type Row = Record<string, unknown>;

/** One level of the question bank, loaded lazily for the pickers. */
export async function catalogChildren(
  kind: CatalogKind,
  parentId: string | null
): Promise<Ok<{ items: CatalogItem[] }>> {
  const a = await adminDb();
  if (!a.ok) return a;
  const db = a.db;
  if (kind !== "faculty" && !isUuid(parentId)) return { ok: false, error: "Invalid request." };

  try {
    if (kind === "faculty") {
      const { data, error } = await db.from("qcm_faculties").select("id, name").order("sort_order", { ascending: true }).order("name", { ascending: true });
      if (error) throw error;
      // faculty staff only see their own faculties' question bank
      const rows = ((data ?? []) as Row[]).filter((r) => a.scope === "all" || a.scope.includes(String(r.id)));
      return { ok: true, items: rows.map((r) => ({ id: String(r.id), label: String(r.name) })) };
    }
    if (kind === "year" && a.scope !== "all" && !a.scope.includes(String(parentId))) return { ok: true, items: [] };
    if (kind === "year") {
      const { data, error } = await db.from("qcm_years").select("id, label").eq("faculty_id", parentId).order("sort_order", { ascending: true });
      if (error) throw error;
      return { ok: true, items: ((data ?? []) as Row[]).map((r) => ({ id: String(r.id), label: String(r.label) })) };
    }
    if (kind === "unit") {
      const { data, error } = await db.from("qcm_units").select("id, title").eq("year_id", parentId).order("sort_order", { ascending: true }).order("title", { ascending: true });
      if (error) throw error;
      return { ok: true, items: ((data ?? []) as Row[]).map((r) => ({ id: String(r.id), label: String(r.title) })) };
    }
    if (kind === "module") {
      const { data, error } = await db.from("qcm_modules").select("id, title").eq("unit_id", parentId).eq("is_active", true).order("title", { ascending: true });
      if (error) throw error;
      const mods = (data ?? []) as Row[];
      const items: CatalogItem[] = [];
      for (const m of mods.slice(0, 80)) {
        const { data: ls } = await db.from("qcm_lessons").select("id").eq("module_id", m.id).eq("is_active", true);
        const lessonIds = ((ls ?? []) as Row[]).map((l) => String(l.id));
        let count = 0;
        if (lessonIds.length > 0) {
          const r = await db.from("qcm_questions").select("id", { count: "exact", head: true }).in("lesson_id", lessonIds).eq("is_active", true);
          count = r.count ?? 0;
        }
        items.push({ id: String(m.id), label: String(m.title), count });
      }
      return { ok: true, items };
    }
    if (kind === "lesson") {
      const { data, error } = await db.from("qcm_lessons").select("id, title").eq("module_id", parentId).eq("is_active", true).order("sort_order", { ascending: true }).order("title", { ascending: true });
      if (error) throw error;
      const items: CatalogItem[] = [];
      for (const l of ((data ?? []) as Row[]).slice(0, 120)) {
        const r = await db.from("qcm_questions").select("id", { count: "exact", head: true }).eq("lesson_id", l.id).eq("is_active", true);
        items.push({ id: String(l.id), label: String(l.title), count: r.count ?? 0 });
      }
      return { ok: true, items };
    }
    // questions of one lesson
    const { data, error } = await db
      .from("qcm_questions")
      .select("id, question_text, qcm_options(id, is_correct)")
      .eq("lesson_id", parentId)
      .eq("is_active", true)
      .order("created_at", { ascending: true })
      .limit(400);
    if (error) throw error;
    return {
      ok: true,
      items: ((data ?? []) as Row[]).map((r) => {
        const opts = (Array.isArray(r.qcm_options) ? r.qcm_options : []) as Row[];
        return {
          id: String(r.id),
          label: String(r.question_text ?? "").slice(0, 220),
          usable: opts.length >= 2 && opts.some((o) => o.is_correct === true),
        };
      }),
    };
  } catch (e) {
    console.error("[exams] catalog failed:", e instanceof Error ? e.message : "unknown");
    return { ok: false, error: "Couldn't load the question bank. Please try again." };
  }
}
