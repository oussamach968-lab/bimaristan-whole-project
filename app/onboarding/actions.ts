"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";
import { isUuid } from "@/lib/academic-types";

export type SaveAcademicResult = { ok: true } | { ok: false; error: string };

const GENERIC =
  "That selection isn't available any more. Please go back and choose again.";

/**
 * Save the signed-in STUDENT's academic profile.
 *
 * Nothing from the browser is trusted: the ids are re-read from the database
 * here, and the same rules are enforced again by the validation trigger on
 * student_profiles (migration 0030). Writes go through the user's own client,
 * so row-level security limits them to their own row. Role and every other
 * account field are never touched.
 */
export async function saveAcademicProfile(
  programId: string,
  programYearId: string
): Promise<SaveAcademicResult> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in again." };
  if (me.role !== "student") {
    return { ok: false, error: "Only student accounts have an academic profile." };
  }
  if (!isUuid(programId) || !isUuid(programYearId)) return { ok: false, error: GENERIC };

  const supabase = await createClient();

  // 1. The program must exist and be fully active (program, discipline, university).
  const { data: prog } = await supabase
    .from("academic_programs")
    .select("id, is_active, academic_disciplines(is_active), universities(is_active)")
    .eq("id", programId)
    .maybeSingle();
  const p = prog as unknown as {
    is_active: boolean;
    academic_disciplines: { is_active: boolean } | null;
    universities: { is_active: boolean } | null;
  } | null;
  if (!p || !p.is_active || !p.academic_disciplines?.is_active || !p.universities?.is_active) {
    return { ok: false, error: GENERIC };
  }

  // 2. The year must exist, be active, and belong to THAT program.
  const { data: yr } = await supabase
    .from("program_years")
    .select("id, is_active")
    .eq("id", programYearId)
    .eq("program_id", programId)
    .maybeSingle();
  const y = yr as unknown as { is_active: boolean } | null;
  if (!y || !y.is_active) return { ok: false, error: GENERIC };

  // 3. Save only the academic columns of the student's own row.
  const values = {
    program_id: programId,
    program_year_id: programYearId,
    academic_completed_at: new Date().toISOString(),
  };

  const { data: existing, error: readErr } = await supabase
    .from("student_profiles")
    .select("user_id")
    .eq("user_id", me.id)
    .maybeSingle();
  if (readErr) return { ok: false, error: "Couldn't save right now. Please try again." };

  // The generated types only cover users/wallets, so writes use the same
  // narrow cast the rest of the codebase uses (see settings/actions.ts).
  const db = supabase as unknown as {
    from: (t: string) => {
      update: (v: Record<string, unknown>) => {
        eq: (k: string, val: string) => Promise<{ error: { code?: string; message: string } | null }>;
      };
      insert: (v: Record<string, unknown>) => Promise<{ error: { code?: string; message: string } | null }>;
    };
  };
  const { error } = existing
    ? await db.from("student_profiles").update(values).eq("user_id", me.id)
    : await db.from("student_profiles").insert({ user_id: me.id, ...values });

  if (error) {
    // The database trigger rejects invalid combinations with check_violation.
    return {
      ok: false,
      error:
        error.code === "23514"
          ? GENERIC
          : "Couldn't save right now. Please try again.",
    };
  }

  revalidatePath("/dashboard", "layout");
  revalidatePath("/dashboard/settings");
  return { ok: true };
}
