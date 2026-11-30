import { createClient } from "@/lib/supabase/server";
import type {
  AcademicCatalog,
  AcademicStatus,
  AcademicSummary,
} from "@/lib/academic-types";

type Row = Record<string, unknown>;

const bySort = (a: Row, b: Row) =>
  Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0) ||
  String(a.name ?? a.label ?? "").localeCompare(String(b.name ?? b.label ?? ""));

/**
 * The catalog a student may pick from: ACTIVE disciplines, universities,
 * programs and years only, and only programs whose discipline AND university
 * are both active. Read through the user client (RLS).
 */
export async function getActiveCatalog(): Promise<AcademicCatalog> {
  const supabase = await createClient();

  const [d, u, p, y] = await Promise.all([
    supabase.from("academic_disciplines").select("id, name, slug, sort_order").eq("is_active", true),
    supabase.from("universities").select("id, name, city, sort_order").eq("is_active", true),
    supabase.from("academic_programs").select("id, discipline_id, university_id, sort_order").eq("is_active", true),
    supabase.from("program_years").select("id, program_id, label, year_number, sort_order").eq("is_active", true),
  ]);

  const disciplines = ((d.data ?? []) as unknown as Row[]).sort(bySort);
  const universities = ((u.data ?? []) as unknown as Row[]).sort(bySort);
  const programsRaw = ((p.data ?? []) as unknown as Row[]).sort(bySort);
  const yearsRaw = ((y.data ?? []) as unknown as Row[]).sort(bySort);

  const discIds = new Set(disciplines.map((x) => String(x.id)));
  const uniById = new Map(universities.map((x) => [String(x.id), x]));

  const programs = programsRaw
    .filter((x) => discIds.has(String(x.discipline_id)) && uniById.has(String(x.university_id)))
    .map((x) => {
      const uni = uniById.get(String(x.university_id))!;
      return {
        id: String(x.id),
        disciplineId: String(x.discipline_id),
        universityId: String(x.university_id),
        universityName: String(uni.name),
        city: (uni.city as string | null) ?? null,
      };
    });
  const progIds = new Set(programs.map((x) => x.id));

  const years = yearsRaw
    .filter((x) => progIds.has(String(x.program_id)))
    .map((x) => ({
      id: String(x.id),
      programId: String(x.program_id),
      label: String(x.label),
      yearNumber: x.year_number == null ? null : Number(x.year_number),
    }));

  return {
    disciplines: disciplines.map((x) => ({
      id: String(x.id),
      name: String(x.name),
      slug: String(x.slug),
    })),
    programs,
    years,
  };
}

/** Resolve display names for a saved selection (works even if now inactive). */
export async function resolveSummary(
  programId: string,
  yearId: string
): Promise<AcademicSummary | null> {
  const supabase = await createClient();
  const [prog, year] = await Promise.all([
    supabase
      .from("academic_programs")
      .select("id, academic_disciplines(name), universities(name)")
      .eq("id", programId)
      .maybeSingle(),
    supabase.from("program_years").select("id, label").eq("id", yearId).maybeSingle(),
  ]);
  const p = prog.data as unknown as {
    academic_disciplines: { name: string } | null;
    universities: { name: string } | null;
  } | null;
  const yr = year.data as unknown as { label: string } | null;
  if (!p || !yr) return null;
  return {
    programId,
    yearId,
    disciplineName: p.academic_disciplines?.name ?? "—",
    universityName: p.universities?.name ?? "—",
    yearLabel: yr.label,
  };
}

/**
 * Has this student completed their academic profile?
 * Any read error => "unknown" (callers fail open, see academic-types.ts).
 */
export async function getAcademicStatus(userId: string): Promise<AcademicStatus> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("student_profiles")
      .select("program_id, program_year_id, academic_completed_at")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) return { state: "unknown" };
    const row = data as unknown as {
      program_id: string | null;
      program_year_id: string | null;
      academic_completed_at: string | null;
    } | null;

    if (!row || !row.academic_completed_at || !row.program_id || !row.program_year_id) {
      return { state: "incomplete" };
    }
    return {
      state: "complete",
      summary: await resolveSummary(row.program_id, row.program_year_id),
    };
  } catch {
    return { state: "unknown" };
  }
}
