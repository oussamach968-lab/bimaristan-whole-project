"use server";

import { adminDb } from "@/lib/manual-payments";
import { calcBySlug } from "@/lib/exam-calc-db";
import { markExam, type CalcResult } from "@/lib/exam-calc";

/** Mark the student's answers (anyone can use it, no account). The correction stays on the server until now. */
export async function calculateExam(slug: string, mine: string[]): Promise<{ ok: true; result: CalcResult } | { ok: false; error: string }> {
  const calc = typeof slug === "string" && /^[a-z0-9-]{1,90}$/.test(slug) ? await calcBySlug(slug) : null;
  if (!calc || calc.status !== "published") return { ok: false, error: "This exam isn't available." };
  const answers = Array.isArray(mine) ? mine.slice(0, calc.answers.length).map((x) => String(x ?? "").slice(0, 8)) : [];
  const result = markExam(calc.answers, calc.kind, answers);
  // how many times it was used (a rough count for the admins)
  await adminDb().from("exam_calculators").update({ uses: calc.uses + 1 }).eq("id", calc.id);
  return { ok: true, result };
}
