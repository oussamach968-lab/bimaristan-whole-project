"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";
import { isUuid } from "@/lib/academic-types";

export type AcademicAdminResult = { ok: true } | { ok: false; error: string };

type DbError = { code?: string; message: string } | null;
type Db = {
  from: (t: string) => {
    insert: (v: Record<string, unknown>) => Promise<{ error: DbError }>;
    update: (v: Record<string, unknown>) => {
      eq: (k: string, val: string) => Promise<{ error: DbError }>;
    };
  };
};

/**
 * Authorization is enforced twice: here (admin / super_admin only) and again
 * by the database — every catalog table's write policy is is_super_admin().
 * Nothing in this file can delete a record; "removing" means is_active=false.
 */
async function adminDb(): Promise<
  { ok: true; db: Db; raw: Awaited<ReturnType<typeof createClient>> } | { ok: false; error: string }
> {
  const me = await getAppUser();
  if (!me || (me.role !== "super_admin" && me.role !== "admin")) {
    return { ok: false, error: "You don't have permission to manage the academic catalog." };
  }
  const raw = await createClient();
  return { ok: true, db: raw as unknown as Db, raw };
}

function friendly(error: DbError): AcademicAdminResult {
  if (!error) {
    revalidatePath("/dashboard/admin/academics");
    return { ok: true };
  }
  if (error.code === "23505") return { ok: false, error: "That already exists." };
  if (error.code === "23514") return { ok: false, error: error.message };
  if (error.code === "42501") return { ok: false, error: "You don't have permission to do that." };
  return { ok: false, error: "Couldn't save. Please try again." };
}

function cleanText(v: unknown, max = 100): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim().replace(/\s+/g, " ");
  return t && t.length <= max ? t : null;
}

function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function cleanYearNumber(v: unknown): number | null | undefined {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 12 ? n : undefined; // undefined = invalid
}

// ----- Disciplines ----------------------------------------------------------

export async function createDiscipline(name: string): Promise<AcademicAdminResult> {
  const a = await adminDb();
  if (!a.ok) return a;
  const n = cleanText(name);
  const slug = n ? slugify(n) : "";
  if (!n || !slug) return { ok: false, error: "Enter a discipline name." };
  return friendly((await a.db.from("academic_disciplines").insert({ name: n, slug })).error);
}

export async function renameDiscipline(id: string, name: string): Promise<AcademicAdminResult> {
  const a = await adminDb();
  if (!a.ok) return a;
  const n = cleanText(name);
  if (!isUuid(id) || !n) return { ok: false, error: "Enter a discipline name." };
  return friendly((await a.db.from("academic_disciplines").update({ name: n }).eq("id", id)).error);
}

export async function setDisciplineActive(id: string, active: boolean): Promise<AcademicAdminResult> {
  const a = await adminDb();
  if (!a.ok) return a;
  if (!isUuid(id)) return { ok: false, error: "Invalid record." };
  return friendly((await a.db.from("academic_disciplines").update({ is_active: !!active }).eq("id", id)).error);
}

// ----- Universities ---------------------------------------------------------

export async function createUniversity(name: string, city: string): Promise<AcademicAdminResult> {
  const a = await adminDb();
  if (!a.ok) return a;
  const n = cleanText(name, 150);
  if (!n) return { ok: false, error: "Enter a university name." };
  return friendly((await a.db.from("universities").insert({ name: n, city: cleanText(city) })).error);
}

export async function updateUniversity(id: string, name: string, city: string): Promise<AcademicAdminResult> {
  const a = await adminDb();
  if (!a.ok) return a;
  const n = cleanText(name, 150);
  if (!isUuid(id) || !n) return { ok: false, error: "Enter a university name." };
  return friendly((await a.db.from("universities").update({ name: n, city: cleanText(city) }).eq("id", id)).error);
}

export async function setUniversityActive(id: string, active: boolean): Promise<AcademicAdminResult> {
  const a = await adminDb();
  if (!a.ok) return a;
  if (!isUuid(id)) return { ok: false, error: "Invalid record." };
  return friendly((await a.db.from("universities").update({ is_active: !!active }).eq("id", id)).error);
}

// ----- Programs (a discipline at a university) -------------------------------

export async function createProgram(
  disciplineId: string,
  universityId: string,
  qcmFacultyId: string | null
): Promise<AcademicAdminResult> {
  const a = await adminDb();
  if (!a.ok) return a;
  if (!isUuid(disciplineId) || !isUuid(universityId)) {
    return { ok: false, error: "Choose a discipline and a university." };
  }
  if (qcmFacultyId !== null && !isUuid(qcmFacultyId)) return { ok: false, error: "Invalid content faculty." };
  return friendly(
    (
      await a.db.from("academic_programs").insert({
        discipline_id: disciplineId,
        university_id: universityId,
        qcm_faculty_id: qcmFacultyId,
      })
    ).error
  );
}

export async function setProgramFaculty(
  programId: string,
  qcmFacultyId: string | null
): Promise<AcademicAdminResult> {
  const a = await adminDb();
  if (!a.ok) return a;
  if (!isUuid(programId)) return { ok: false, error: "Invalid record." };
  if (qcmFacultyId !== null && !isUuid(qcmFacultyId)) return { ok: false, error: "Invalid content faculty." };

  // Don't leave years pointing at content from a different faculty.
  const { data } = await a.raw
    .from("program_years")
    .select("id")
    .eq("program_id", programId)
    .not("qcm_year_id", "is", null)
    .limit(1);
  if (((data as unknown as unknown[] | null)?.length ?? 0) > 0) {
    return {
      ok: false,
      error: "Unlink this program's years from QCM content first, then change the content faculty.",
    };
  }
  return friendly(
    (await a.db.from("academic_programs").update({ qcm_faculty_id: qcmFacultyId }).eq("id", programId)).error
  );
}

export async function setProgramActive(id: string, active: boolean): Promise<AcademicAdminResult> {
  const a = await adminDb();
  if (!a.ok) return a;
  if (!isUuid(id)) return { ok: false, error: "Invalid record." };
  return friendly((await a.db.from("academic_programs").update({ is_active: !!active }).eq("id", id)).error);
}

// ----- Program years ---------------------------------------------------------

export async function createProgramYear(
  programId: string,
  label: string,
  yearNumber: number | string | null,
  qcmYearId: string | null
): Promise<AcademicAdminResult> {
  const a = await adminDb();
  if (!a.ok) return a;
  const l = cleanText(label, 60);
  const num = cleanYearNumber(yearNumber);
  if (!isUuid(programId) || !l) return { ok: false, error: "Enter a year label." };
  if (num === undefined) return { ok: false, error: "Year number must be between 1 and 12." };
  if (qcmYearId !== null && !isUuid(qcmYearId)) return { ok: false, error: "Invalid content year." };
  return friendly(
    (
      await a.db.from("program_years").insert({
        program_id: programId,
        label: l,
        year_number: num,
        qcm_year_id: qcmYearId,
        sort_order: num ?? 0,
      })
    ).error
  );
}

export async function updateProgramYear(
  id: string,
  label: string,
  yearNumber: number | string | null,
  qcmYearId: string | null
): Promise<AcademicAdminResult> {
  const a = await adminDb();
  if (!a.ok) return a;
  const l = cleanText(label, 60);
  const num = cleanYearNumber(yearNumber);
  if (!isUuid(id) || !l) return { ok: false, error: "Enter a year label." };
  if (num === undefined) return { ok: false, error: "Year number must be between 1 and 12." };
  if (qcmYearId !== null && !isUuid(qcmYearId)) return { ok: false, error: "Invalid content year." };
  return friendly(
    (
      await a.db
        .from("program_years")
        .update({ label: l, year_number: num, qcm_year_id: qcmYearId, sort_order: num ?? 0 })
        .eq("id", id)
    ).error
  );
}

export async function setProgramYearActive(id: string, active: boolean): Promise<AcademicAdminResult> {
  const a = await adminDb();
  if (!a.ok) return a;
  if (!isUuid(id)) return { ok: false, error: "Invalid record." };
  return friendly((await a.db.from("program_years").update({ is_active: !!active }).eq("id", id)).error);
}
