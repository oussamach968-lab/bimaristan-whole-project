"use server";

import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/supabase/auth";
import { UUID_RE, adminDb } from "@/lib/manual-payments";
import { calcById } from "@/lib/exam-calc-db";
import { parseCorrection, slugify, type CalcKind } from "@/lib/exam-calc";

export type CalcAdminResult = { ok: true; id?: string } | { ok: false; error: string };

async function requireAdmin() {
  const me = await getAppUser();
  if (!me || !["admin", "super_admin"].includes(me.role)) return { ok: false as const, error: "Only admins can manage exam calculators." };
  return { ok: true as const, me };
}

function refresh(slug?: string) {
  revalidatePath("/dashboard/admin/exam-calculators");
  revalidatePath("/exam-calculator");
  if (slug) revalidatePath(`/exam-calculator/${slug}`);
}

function readForm(fd: FormData) {
  const clean = (k: string, max: number) => String(fd.get(k) ?? "").replace(/\s+/g, " ").trim().slice(0, max) || null;
  const title = clean("title", 160);
  const kind = (fd.get("kind") === "scq" ? "scq" : "mcq") as CalcKind;
  const choices = Math.round(Number(fd.get("choices") ?? 5));
  const session = ["ordinaire", "rattrapage", "other"].includes(String(fd.get("session"))) ? String(fd.get("session")) : "ordinaire";
  if (!title || title.length < 2) return { ok: false as const, error: "Give the exam a name." };
  if (!(choices >= 2 && choices <= 8)) return { ok: false as const, error: "Choices must be between 2 and 8." };
  const parsed = parseCorrection(String(fd.get("correction") ?? ""), kind, choices);
  if (!parsed.ok) return { ok: false as const, error: parsed.error };
  return {
    ok: true as const,
    value: {
      title,
      university: clean("university", 120),
      study_year: clean("study_year", 40),
      module: clean("module", 120),
      session,
      exam_year: clean("exam_year", 20),
      kind,
      choices,
      answers: parsed.answers,
      status: fd.get("publish") === "1" ? "published" : "draft",
    },
  };
}

async function uniqueSlug(title: string, exceptId?: string): Promise<string> {
  const base = slugify(title) || "exam";
  for (let i = 0; i < 30; i++) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    const { data } = await adminDb().from("exam_calculators").select("id").eq("slug", slug).maybeSingle();
    const id = (data as { id: string } | null)?.id;
    if (!id || id === exceptId) return slug;
  }
  return `${base}-${crypto.randomUUID().slice(0, 6)}`;
}

export async function createCalc(fd: FormData): Promise<CalcAdminResult> {
  const a = await requireAdmin();
  if (!a.ok) return a;
  const f = readForm(fd);
  if (!f.ok) return f;
  const slug = await uniqueSlug(`${f.value.title} ${f.value.exam_year ?? ""} ${f.value.university ?? ""}`);
  const { data, error } = await adminDb().from("exam_calculators").insert({ ...f.value, slug, created_by: a.me.id }).select("id").single();
  if (error || !data) return { ok: false, error: "Could not save. Try again." };
  refresh(slug);
  return { ok: true, id: (data as { id: string }).id };
}

export async function updateCalc(id: string, fd: FormData): Promise<CalcAdminResult> {
  const a = await requireAdmin();
  if (!a.ok) return a;
  if (!UUID_RE.test(String(id))) return { ok: false, error: "Exam not found." };
  const old = await calcById(id);
  if (!old) return { ok: false, error: "Exam not found." };
  const f = readForm(fd);
  if (!f.ok) return f;
  const { error } = await adminDb().from("exam_calculators").update({ ...f.value, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false, error: "Could not save. Try again." };
  refresh(old.slug);
  return { ok: true, id };
}

export async function deleteCalc(id: string): Promise<CalcAdminResult> {
  const a = await requireAdmin();
  if (!a.ok) return a;
  if (!UUID_RE.test(String(id))) return { ok: false, error: "Exam not found." };
  const old = await calcById(id);
  await adminDb().from("exam_calculators").delete().eq("id", id);
  refresh(old?.slug);
  return { ok: true };
}
