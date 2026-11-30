import { createClient } from "@/lib/supabase/server";
import type {
  AcademicGroup,
  AdminExamDetail,
  AdminExamItem,
  AdminExamRow,
  AdminResultRow,
  AdminResults,
  AttemptStatus,
  ExamAttemptState,
  ExamAttemptSummary,
  ExamOption,
  ExamPhase,
  ExamQuestion,
  ExamResult,
  ExamStatus,
  ExamSummary,
  ResultsRelease,
  ReviewQuestion,
  SelectionMode,
  StartOutcome,
} from "@/lib/exam-types";

type Row = Record<string, unknown>;
type RpcResult = { data: unknown; error: { message: string; code?: string } | null };
type RpcClient = {
  rpc: (fn: string, args?: Record<string, unknown>) => Promise<RpcResult>;
};

async function rpc(fn: string, args?: Record<string, unknown>): Promise<{ ok: true; data: unknown } | { ok: false; denied?: boolean }> {
  try {
    const supabase = (await createClient()) as unknown as RpcClient;
    const { data, error } = await supabase.rpc(fn, args ?? {});
    if (error) {
      // an exam of another faculty: treated as "not found" for faculty admins / moderators
      const e = error as { message: string; code?: string };
      if (e.code === "42501" || /of your faculty|Only admins/i.test(e.message)) return { ok: false, denied: true };
      console.error(`[exams] ${fn} failed:`, error.message);
      return { ok: false };
    }
    return { ok: true, data };
  } catch (e) {
    console.error(`[exams] ${fn} error:`, e instanceof Error ? e.message : "unknown");
    return { ok: false };
  }
}

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const strOrNull = (v: unknown): string | null => (typeof v === "string" ? v : null);
const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const numOrNull = (v: unknown): number | null => (v == null ? null : num(v));
const strArray = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

function mapOptions(v: unknown): ExamOption[] {
  return ((Array.isArray(v) ? v : []) as Row[]).map((o) => ({
    id: str(o.id),
    text: str(o.text),
    textEn: strOrNull(o.text_en),
  }));
}

function mapAttempt(a: Row): ExamAttemptSummary {
  return {
    id: str(a.id),
    attemptNo: num(a.attempt_no),
    status: str(a.status) as AttemptStatus,
    startedAt: str(a.started_at),
    deadlineAt: str(a.deadline_at),
    submittedAt: strOrNull(a.submitted_at),
    questionCount: num(a.question_count),
    score: numOrNull(a.score),
    released: a.released === true,
  };
}

function mapSummary(e: Row): ExamSummary {
  return {
    id: str(e.id),
    title: str(e.title),
    description: strOrNull(e.description),
    instructions: strOrNull(e.instructions),
    status: str(e.status) as ExamStatus,
    phase: str(e.phase) as ExamPhase,
    durationMinutes: num(e.duration_minutes),
    startsAt: strOrNull(e.starts_at),
    endsAt: strOrNull(e.ends_at),
    questionCount: num(e.question_count),
    allowReview: e.allow_review === true,
    resultsRelease: str(e.results_release) as ResultsRelease,
    hasPassword: e.has_password === true,
    maxAttempts: num(e.max_attempts),
    attemptsUsed: num(e.attempts_used),
    activeAttemptId: strOrNull(e.active_attempt_id),
    canStart: e.can_start === true,
    attempts: ((Array.isArray(e.attempts) ? e.attempts : []) as Row[]).map(mapAttempt),
  };
}

/* ------------------------------------------------------------------ */
/*  Student                                                            */
/* ------------------------------------------------------------------ */

export type ExamListResult =
  | { ok: true; status: "ok"; exams: ExamSummary[] }
  | { ok: true; status: "not_onboarded" }
  | { ok: false };

export async function getExamList(): Promise<ExamListResult> {
  const r = await rpc("exam_list");
  if (!r.ok) return { ok: false };
  const raw = r.data as Row | null;
  if (raw?.status === "ok") {
    return { ok: true, status: "ok", exams: ((raw.exams ?? []) as Row[]).map(mapSummary) };
  }
  if (raw?.status === "not_onboarded") return { ok: true, status: "not_onboarded" };
  return { ok: false };
}

export type ExamGetResult =
  | { ok: true; status: "ok"; exam: ExamSummary }
  | { ok: true; status: "not_onboarded" | "not_found" }
  | { ok: false };

export async function getExam(examId: string): Promise<ExamGetResult> {
  const r = await rpc("exam_get", { p_exam_id: examId });
  if (!r.ok) return { ok: false };
  const raw = r.data as Row | null;
  if (raw?.status === "ok" && raw.exam) return { ok: true, status: "ok", exam: mapSummary(raw.exam as Row) };
  if (raw?.status === "not_onboarded" || raw?.status === "not_found") return { ok: true, status: raw.status };
  return { ok: false };
}

/** Used by the server action; never throws. */
export async function startExamRpc(examId: string, password: string | null): Promise<StartOutcome> {
  const r = await rpc("exam_start", { p_exam_id: examId, p_password: password });
  if (!r.ok) return { status: "error" };
  const raw = (r.data ?? {}) as Row;
  switch (raw.status) {
    case "ok":
      return { status: "ok", attemptId: str(raw.attempt_id), resumed: raw.resumed === true };
    case "wrong_password":
      return { status: "wrong_password", attemptsLeft: num(raw.attempts_left) };
    case "locked":
      return { status: "locked", retryAfterSeconds: num(raw.retry_after_seconds) };
    case "not_available": {
      const reason = raw.reason === "not_open_yet" || raw.reason === "ended" ? raw.reason : "closed";
      return { status: "not_available", reason, startsAt: strOrNull(raw.starts_at) ?? undefined };
    }
    case "password_required":
    case "no_attempts_left":
    case "no_questions":
    case "not_onboarded":
    case "not_eligible":
    case "not_found":
      return { status: raw.status } as StartOutcome;
    default:
      return { status: "error" };
  }
}

export type AttemptStateResult = { ok: true; data: ExamAttemptState } | { ok: false };

export async function getAttemptState(attemptId: string): Promise<AttemptStateResult> {
  const r = await rpc("exam_attempt_state", { p_attempt: attemptId });
  if (!r.ok) return { ok: false };
  const raw = r.data as Row | null;
  if (raw?.status === "ok") {
    const questions: ExamQuestion[] = ((raw.questions ?? []) as Row[]).map((q) => ({
      id: str(q.id),
      position: num(q.position),
      text: str(q.text),
      textEn: strOrNull(q.text_en),
      imageUrl: strOrNull(q.image_url),
      options: mapOptions(q.options),
      multiple: q.multiple === true,
      selected: strArray(q.selected),
    }));
    return {
      ok: true,
      data: {
        status: "ok",
        attemptId: str(raw.attempt_id),
        examId: str(raw.exam_id),
        title: str(raw.title),
        durationMinutes: num(raw.duration_minutes),
        remainingSeconds: num(raw.remaining_seconds),
        questions,
      },
    };
  }
  if (raw?.status === "finished") return { ok: true, data: { status: "finished" } };
  if (raw?.status === "not_found") return { ok: true, data: { status: "not_found" } };
  return { ok: false };
}

export type ExamResultResult = { ok: true; data: ExamResult } | { ok: false };

export async function getExamResult(attemptId: string): Promise<ExamResultResult> {
  const r = await rpc("exam_result", { p_attempt: attemptId });
  if (!r.ok) return { ok: false };
  const raw = r.data as Row | null;
  const status = raw?.status;
  if (status === "in_progress" || status === "not_found") return { ok: true, data: { status } };
  if (!raw) return { ok: false };

  const base = {
    examId: str(raw.exam_id),
    title: str(raw.title),
    attemptNo: num(raw.attempt_no),
    attemptStatus: str(raw.attempt_status) as AttemptStatus,
    submittedAt: strOrNull(raw.submitted_at),
    questionCount: num(raw.question_count),
  };
  if (status === "pending") {
    return {
      ok: true,
      data: {
        status: "pending",
        ...base,
        endsAt: strOrNull(raw.ends_at),
        resultsRelease: str(raw.results_release) as ResultsRelease,
      },
    };
  }
  if (status === "ok") {
    const review: ReviewQuestion[] | null = Array.isArray(raw.review)
      ? (raw.review as Row[]).map((q) => ({
          id: str(q.id),
          position: num(q.position),
          text: str(q.text),
          textEn: strOrNull(q.text_en),
          imageUrl: strOrNull(q.image_url),
          explanation: strOrNull(q.explanation),
          explanationEn: strOrNull(q.explanation_en),
          options: mapOptions(q.options),
          multiple: q.multiple === true,
          correctOptionIds: strArray(q.correct_option_ids),
          selected: strArray(q.selected),
          result:
            q.result === "correct"
              ? "correct"
              : q.result === "partial"
                ? "partial"
                : q.result === "incorrect"
                  ? "incorrect"
                  : "unanswered",
          rightPicked: num(q.right_picked),
          rightTotal: num(q.right_total),
        }))
      : null;
    return {
      ok: true,
      data: {
        status: "ok",
        ...base,
        score: num(raw.score),
        correctCount: num(raw.correct_count),
        incorrectCount: num(raw.incorrect_count),
        partialCount: numOrNull(raw.partial_count),
        unansweredCount: num(raw.unanswered_count),
        allowReview: raw.allow_review === true,
        review,
      },
    };
  }
  return { ok: false };
}

/* ------------------------------------------------------------------ */
/*  Admin                                                              */
/* ------------------------------------------------------------------ */

export async function getAdminExamList(): Promise<AdminExamRow[] | null> {
  const r = await rpc("exam_admin_list");
  if (!r.ok || !Array.isArray(r.data)) return null;
  return (r.data as Row[]).map((e) => ({
    id: str(e.id),
    title: str(e.title),
    status: str(e.status) as ExamStatus,
    durationMinutes: num(e.duration_minutes),
    startsAt: strOrNull(e.starts_at),
    endsAt: strOrNull(e.ends_at),
    selectionMode: str(e.selection_mode) as SelectionMode,
    questionCount: num(e.question_count),
    hasPassword: e.has_password === true,
    groupIds: strArray(e.group_ids),
    attempts: num(e.attempts),
    participants: num(e.participants),
    createdAt: str(e.created_at),
  }));
}

export async function getAdminExam(examId: string): Promise<AdminExamDetail | "not_found" | null> {
  const r = await rpc("exam_admin_get", { p_exam_id: examId });
  if (!r.ok) return r.denied ? "not_found" : null;
  const raw = r.data as Row | null;
  if (raw?.status === "not_found") return "not_found";
  if (raw?.status !== "ok" || !raw.exam) return null;
  const e = raw.exam as Row;
  return {
    exam: {
      id: str(e.id),
      title: str(e.title),
      description: strOrNull(e.description),
      instructions: strOrNull(e.instructions),
      status: str(e.status) as ExamStatus,
      durationMinutes: num(e.duration_minutes),
      startsAt: strOrNull(e.starts_at),
      endsAt: strOrNull(e.ends_at),
      selectionMode: str(e.selection_mode) as SelectionMode,
      questionCount: numOrNull(e.question_count),
      allowReview: e.allow_review === true,
      resultsRelease: str(e.results_release) as ResultsRelease,
      maxAttempts: num(e.max_attempts),
      hasPassword: e.has_password === true,
    },
    groupIds: strArray(raw.group_ids),
    items: ((raw.items ?? []) as Row[]).map((q): AdminExamItem =>
      q.kind === "custom"
        ? {
            kind: "custom",
            id: str(q.id),
            text: str(q.text),
            explanation: str(q.explanation),
            options: ((q.options ?? []) as Row[]).map((o) => ({ text: str(o.text), correct: o.correct === true })),
          }
        : { kind: "bank", id: str(q.id), text: str(q.text), active: q.active === true, usable: q.usable === true }
    ),
    modules: ((raw.modules ?? []) as Row[]).map((m) => ({
      id: str(m.id),
      title: str(m.title),
      activeQuestions: num(m.active_questions),
    })),
    attemptsCount: num(raw.attempts_count),
  };
}

export async function getAdminResults(examId: string): Promise<AdminResults | "not_found" | null> {
  const r = await rpc("exam_admin_results", { p_exam_id: examId });
  if (!r.ok) return r.denied ? "not_found" : null;
  const raw = r.data as Row | null;
  if (raw?.status === "not_found") return "not_found";
  if (raw?.status !== "ok") return null;
  const e = (raw.exam ?? {}) as Row;
  const s = (raw.stats ?? {}) as Row;
  return {
    exam: {
      id: str(e.id),
      title: str(e.title),
      status: str(e.status) as ExamStatus,
      durationMinutes: num(e.duration_minutes),
      maxAttempts: num(e.max_attempts),
    },
    stats: {
      eligibleStudents: num(s.eligible_students),
      participants: num(s.participants),
      finished: num(s.finished),
      inProgress: num(s.in_progress),
      avgScore: numOrNull(s.avg_score),
      minScore: numOrNull(s.min_score),
      maxScore: numOrNull(s.max_score),
    },
    rows: ((raw.rows ?? []) as Row[]).map(
      (x): AdminResultRow => ({
        attemptId: str(x.attempt_id),
        userId: str(x.user_id),
        name: str(x.name),
        email: strOrNull(x.email),
        attemptNo: num(x.attempt_no),
        status: str(x.status) as AttemptStatus,
        startedAt: str(x.started_at),
        submittedAt: strOrNull(x.submitted_at),
        score: numOrNull(x.score),
        correctCount: numOrNull(x.correct_count),
        incorrectCount: numOrNull(x.incorrect_count),
        partialCount: numOrNull(x.partial_count),
        unansweredCount: numOrNull(x.unanswered_count),
        questionCount: num(x.question_count),
        extraAttempts: num(x.extra_attempts),
      })
    ),
  };
}

/** Every active academic group ("Medicine · Constantine · Year 3"), for the group picker. */
/** The groups exams can be given to. `onlyFaculties`: keep the groups of these MCQ faculties only (faculty staff). */
export async function getAcademicGroups(onlyFaculties?: "all" | string[]): Promise<AcademicGroup[] | null> {
  try {
    const supabase = await createClient();
    let keep: ((py: Row) => boolean) | null = null;
    if (onlyFaculties && onlyFaculties !== "all") {
      const { data: ys } = await supabase.from("qcm_years").select("id, faculty_id");
      const yearFaculty = new Map(((ys ?? []) as unknown as Row[]).map((y) => [str(y.id), str(y.faculty_id)]));
      const allowed = new Set(onlyFaculties);
      keep = (x) => !!x.qcm_year_id && allowed.has(yearFaculty.get(str(x.qcm_year_id)) ?? "");
    }
    const [py, ap, di, un] = await Promise.all([
      supabase.from("program_years").select("id, program_id, label, is_active, qcm_year_id"),
      supabase.from("academic_programs").select("id, discipline_id, university_id, is_active"),
      supabase.from("academic_disciplines").select("id, name"),
      supabase.from("universities").select("id, name"),
    ]);
    if (py.error || ap.error || di.error || un.error) {
      console.error("[exams] groups failed:", (py.error ?? ap.error ?? di.error ?? un.error)?.message);
      return null;
    }
    const disc = new Map(((di.data ?? []) as unknown as Row[]).map((x) => [str(x.id), str(x.name)]));
    const uni = new Map(((un.data ?? []) as unknown as Row[]).map((x) => [str(x.id), str(x.name)]));
    const prog = new Map(
      ((ap.data ?? []) as unknown as Row[]).map((x) => [
        str(x.id),
        { d: disc.get(str(x.discipline_id)) ?? "?", u: uni.get(str(x.university_id)) ?? "?", active: x.is_active === true },
      ])
    );
    return ((py.data ?? []) as unknown as Row[])
      .filter((x) => x.is_active === true && prog.get(str(x.program_id))?.active && (!keep || keep(x)))
      .map((x) => {
        const p = prog.get(str(x.program_id))!;
        return { id: str(x.id), label: `${p.d} · ${p.u} · ${str(x.label)}` };
      })
      .sort((a, b) => a.label.localeCompare(b.label));
  } catch (e) {
    console.error("[exams] groups error:", e instanceof Error ? e.message : "unknown");
    return null;
  }
}
