import "server-only";

import { adminDb } from "@/lib/manual-payments";
import type { CalcKind } from "@/lib/exam-calc";

export type CalcRow = {
  id: string;
  slug: string;
  title: string;
  university: string | null;
  study_year: string | null;
  module: string | null;
  session: "ordinaire" | "rattrapage" | "other";
  exam_year: string | null;
  kind: CalcKind;
  choices: number;
  answers: string[];
  status: "draft" | "published";
  uses: number;
  updated_at: string;
};
export const CALC_COLS = "id, slug, title, university, study_year, module, session, exam_year, kind, choices, answers, status, uses, updated_at";

/** What the public list shows (never the correction). */
export type CalcCard = Omit<CalcRow, "answers" | "status" | "uses" | "updated_at"> & { questions: number };

export const toCard = (r: CalcRow): CalcCard => ({
  id: r.id,
  slug: r.slug,
  title: r.title,
  university: r.university,
  study_year: r.study_year,
  module: r.module,
  session: r.session,
  exam_year: r.exam_year,
  kind: r.kind,
  choices: r.choices,
  questions: r.answers.length,
});

export async function publishedCalcs(): Promise<CalcCard[]> {
  const { data } = await adminDb().from("exam_calculators").select(CALC_COLS).eq("status", "published").order("updated_at", { ascending: false });
  return ((data ?? []) as CalcRow[]).map(toCard);
}

export async function calcBySlug(slug: string): Promise<CalcRow | null> {
  const { data } = await adminDb().from("exam_calculators").select(CALC_COLS).eq("slug", slug).maybeSingle();
  return (data as CalcRow | null) ?? null;
}

export async function calcById(id: string): Promise<CalcRow | null> {
  const { data } = await adminDb().from("exam_calculators").select(CALC_COLS).eq("id", id).maybeSingle();
  return (data as CalcRow | null) ?? null;
}
