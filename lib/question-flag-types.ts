// Constants and types for question reports. No server-only imports, so client components can use it.
export const FLAG_REASONS = [
  { value: "wrong_answer", label: "The marked correct answer is wrong" },
  { value: "wrong_explanation", label: "The explanation is wrong or missing" },
  { value: "typo", label: "Typo or unclear wording" },
  { value: "translation", label: "Bad English or French translation" },
  { value: "unclear", label: "The question does not make sense" },
  { value: "other", label: "Something else" },
] as const;

export type FlagReason = (typeof FLAG_REASONS)[number]["value"];
export const FLAG_REASON_LABEL: Record<string, string> = Object.fromEntries(FLAG_REASONS.map((r) => [r.value, r.label]));
export const FLAG_REASON_SHORT: Record<string, string> = {
  wrong_answer: "Wrong answer",
  wrong_explanation: "Explanation",
  typo: "Typo / wording",
  translation: "Translation",
  unclear: "Unclear",
  other: "Other",
};

export type FlagStatus = "open" | "resolved" | "dismissed";
export const isFlagReason = (v: unknown): v is FlagReason => FLAG_REASONS.some((r) => r.value === v);

export type FlagReport = {
  id: string;
  reason: string;
  message: string | null;
  reporter: string;
  created_at: string;
  resolution_note: string | null;
};

export type FlaggedQuestion = {
  question_id: string;
  question_text: string;
  is_active: boolean | null;
  lesson_id: string | null;
  lesson_title: string | null;
  specialty_id: string | null;
  specialty_title: string | null;
  unit_id: string | null;
  year_id: string | null;
  faculty_id: string | null;
  report_count: number;
  last_reported_at: string;
  reasons: Record<string, number> | null;
  reports: FlagReport[];
};

/** Deep link to the screen where the question can be edited. */
export function editLinkFor(q: FlaggedQuestion): string | null {
  if (!q.faculty_id || !q.year_id || !q.unit_id || !q.specialty_id || !q.lesson_id) return null;
  return `/dashboard/admin/qcm/faculty/${q.faculty_id}/year/${q.year_id}/unit/${q.unit_id}/specialty/${q.specialty_id}/lesson/${q.lesson_id}`;
}

