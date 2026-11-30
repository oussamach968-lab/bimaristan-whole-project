/**
 * Exam calculator: reading a pasted correction and marking a student's answers.
 * Shared by the admin page (preview) and the public page (marking). No database here.
 */

export type CalcKind = "mcq" | "scq";
export const LETTERS = "ABCDEFGH";
/** A cancelled question: everyone gets the point. */
export const CANCELLED = "X";

export type ParsedCorrection = { ok: true; answers: string[]; warnings: string[] } | { ok: false; error: string };

/**
 * Reads text like:
 *   1. ABC
 *   2- BD
 *   3) a, c
 *   4: X        (cancelled question)
 * Several answers can be on one line ("1.A 2.BC"). Question numbers must run 1, 2, 3 … with no gap.
 */
export function parseCorrection(text: string, kind: CalcKind, choices: number): ParsedCorrection {
  const allowed = LETTERS.slice(0, choices);
  const found = new Map<number, string>();
  const warnings: string[] = [];
  const re = /(\d{1,3})[ \t]*[.)\-:/][ \t]*(annul[ée]e?|cancell?ed|x(?![a-z])|[a-h]+(?:[ \t,;/+&]+[a-h]+)*(?![a-z]))/gi;
  const src = String(text ?? "").replace(/\r/g, "");
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const n = Number(m[1]);
    const raw = m[2].trim();
    let value: string;
    if (/^(annul|cancel|x$)/i.test(raw)) value = CANCELLED;
    else {
      const letters = Array.from(new Set(raw.toUpperCase().replace(/[^A-H]/g, "").split(""))).sort().join("");
      const bad = letters.split("").filter((l) => !allowed.includes(l));
      if (bad.length) return { ok: false, error: `Question ${n}: "${bad.join("")}" is not one of the choices ${allowed.split("").join(" ")}.` };
      if (kind === "scq" && letters.length !== 1) return { ok: false, error: `Question ${n}: a single-choice exam needs exactly one letter (found "${letters}").` };
      value = letters;
    }
    if (found.has(n)) return { ok: false, error: `Question ${n} is written twice.` };
    found.set(n, value);
  }
  if (found.size === 0) return { ok: false, error: 'No answers found. Write one question per line, like "1. ABC".' };
  const max = Math.max(...found.keys());
  const missing: number[] = [];
  for (let i = 1; i <= max; i++) if (!found.has(i)) missing.push(i);
  if (missing.length) return { ok: false, error: `Missing question${missing.length > 1 ? "s" : ""}: ${missing.slice(0, 15).join(", ")}${missing.length > 15 ? "…" : ""}.` };
  if (max > 300) return { ok: false, error: "An exam can have 300 questions at most." };
  const answers = Array.from({ length: max }, (_, i) => found.get(i + 1)!);
  const cancelled = answers.filter((a) => a === CANCELLED).length;
  if (cancelled) warnings.push(`${cancelled} cancelled question(s): everyone gets the point.`);
  return { ok: true, answers, warnings };
}

/** The correction written back as text (to edit it again). */
export function correctionToText(answers: string[]): string {
  return answers.map((a, i) => `${i + 1}. ${a}`).join("\n");
}

export type QuestionResult = {
  n: number;
  correct: string;
  mine: string;
  status: "full" | "partial" | "wrong" | "blank" | "cancelled";
  points: number;
};

export type CalcResult = {
  mark: number; // out of 20, 2 decimals
  points: number;
  total: number;
  full: number;
  partial: number;
  wrong: number;
  blank: number;
  cancelled: number;
  verdict: Verdict;
  questions: QuestionResult[];
};

export type Verdict = "aced" | "doctor" | "good" | "passed_elim" | "rattrapage";

/**
 * MCQ: same rule as the question bank — all the right letters and no wrong one = 1 point;
 * only right letters but not all of them = the share found (e.g. 2 of 3 = 0.67);
 * any wrong letter = 0. SCQ: the right letter = 1, anything else = 0.
 */
export function markExam(answers: string[], kind: CalcKind, mine: string[]): CalcResult {
  const questions: QuestionResult[] = answers.map((correct, i) => {
    const pick = Array.from(new Set(String(mine[i] ?? "").toUpperCase().replace(/[^A-H]/g, "").split(""))).sort().join("");
    if (correct === CANCELLED) return { n: i + 1, correct, mine: pick, status: "cancelled", points: 1 };
    if (!pick) return { n: i + 1, correct, mine: pick, status: "blank", points: 0 };
    const right = new Set(correct.split(""));
    if (pick.split("").some((l) => !right.has(l))) return { n: i + 1, correct, mine: pick, status: "wrong", points: 0 };
    if (kind === "scq" || pick.length === right.size) return { n: i + 1, correct, mine: pick, status: "full", points: 1 };
    return { n: i + 1, correct, mine: pick, status: "partial", points: pick.length / right.size };
  });
  const points = questions.reduce((s, q) => s + q.points, 0);
  const total = answers.length;
  const mark = total ? Math.round(((points / total) * 20) * 100) / 100 : 0;
  const count = (s: QuestionResult["status"]) => questions.filter((q) => q.status === s).length;
  return { mark, points: Math.round(points * 100) / 100, total, full: count("full"), partial: count("partial"), wrong: count("wrong"), blank: count("blank"), cancelled: count("cancelled"), verdict: verdictOf(mark), questions };
}

export function verdictOf(mark: number): Verdict {
  if (mark >= 20) return "aced";
  if (mark >= 15) return "doctor";
  if (mark >= 10) return "good";
  if (mark >= 5) return "passed_elim";
  return "rattrapage";
}

export const VERDICT_TEXT: Record<Verdict, string> = {
  aced: "You ACED the exam!",
  doctor: "You are a real doctor!",
  good: "Good job!",
  passed_elim: "You passed the eliminatory mark.",
  rattrapage: "You are under the eliminatory mark (rattrapage).",
};

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70);
}
