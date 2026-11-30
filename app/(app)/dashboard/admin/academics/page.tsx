import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import {
  AcademicsManager,
  type AdminCatalog,
} from "./academics-manager";

export const metadata: Metadata = { title: "Academic catalog — Bimaristan Admin" };

type Row = Record<string, unknown>;

export default async function AcademicCatalogPage() {
  await requireRole(["super_admin", "admin"]);
  const supabase = await createClient();

  // Admin sees everything, including inactive records (RLS: is_super_admin()).
  const [d, u, p, y, f, qy] = await Promise.all([
    supabase.from("academic_disciplines").select("id, name, slug, is_active, sort_order"),
    supabase.from("universities").select("id, name, city, is_active, sort_order"),
    supabase.from("academic_programs").select("id, discipline_id, university_id, qcm_faculty_id, is_active, sort_order"),
    supabase.from("program_years").select("id, program_id, label, year_number, qcm_year_id, is_active, sort_order"),
    supabase.from("qcm_faculties").select("id, name").order("name", { ascending: true }),
    supabase.from("qcm_years").select("id, label, faculty_id").order("sort_order", { ascending: true }),
  ]);

  const rows = (r: { data: unknown }) => ((r.data ?? []) as unknown as Row[]);
  const byOrder = (a: Row, b: Row) =>
    Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0) ||
    String(a.name ?? a.label ?? "").localeCompare(String(b.name ?? b.label ?? ""));

  const catalog: AdminCatalog = {
    disciplines: rows(d).sort(byOrder).map((x) => ({
      id: String(x.id), name: String(x.name), isActive: !!x.is_active,
    })),
    universities: rows(u).sort(byOrder).map((x) => ({
      id: String(x.id), name: String(x.name), city: (x.city as string | null) ?? "", isActive: !!x.is_active,
    })),
    programs: rows(p).sort(byOrder).map((x) => ({
      id: String(x.id),
      disciplineId: String(x.discipline_id),
      universityId: String(x.university_id),
      qcmFacultyId: (x.qcm_faculty_id as string | null) ?? null,
      isActive: !!x.is_active,
    })),
    years: rows(y).sort(byOrder).map((x) => ({
      id: String(x.id),
      programId: String(x.program_id),
      label: String(x.label),
      yearNumber: x.year_number == null ? null : Number(x.year_number),
      qcmYearId: (x.qcm_year_id as string | null) ?? null,
      isActive: !!x.is_active,
    })),
    faculties: rows(f).map((x) => ({ id: String(x.id), name: String(x.name) })),
    qcmYears: rows(qy).map((x) => ({
      id: String(x.id), label: String(x.label), facultyId: String(x.faculty_id),
    })),
  };

  return (
    <DashboardShell title="Academic catalog" subtitle="Universities, programs and academic years">
      <p className="mb-8 max-w-2xl text-qcm-muted dark:text-foreground/70">
        This is what students choose from when they set up their academic profile.
        Nothing here is ever deleted: switch a record off to hide it from new
        selections while keeping history. Linking a program or year to QCM content
        only records the relationship; it never moves or changes the content.
      </p>
      <AcademicsManager catalog={catalog} />
    </DashboardShell>
  );
}
