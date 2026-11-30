import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { getFaculty, getYear, getUnit, getSpecialty, getLessons } from "@/lib/qcm-admin-loader";
import { createLesson } from "@/app/(app)/dashboard/admin/qcm/actions";
import { QuickAddForm, Crumbs } from "@/app/(app)/dashboard/admin/qcm/ui";
import { ManageList } from "@/app/(app)/dashboard/admin/qcm/manage-list";

export const metadata: Metadata = { title: "Specialty — QCM Content" };

export default async function SpecialtyPage({
  params,
}: {
  params: Promise<{ facultyId: string; yearId: string; unitId: string; specialtyId: string }>;
}) {
  await requireRole(["super_admin", "admin", "mod"]);
  const { facultyId, yearId, unitId, specialtyId } = await params;
  const [faculty, year, unit, specialty] = await Promise.all([
    getFaculty(facultyId),
    getYear(yearId),
    getUnit(unitId),
    getSpecialty(specialtyId),
  ]);
  if (!faculty || !year || !unit || !specialty) notFound();
  const lessons = await getLessons(specialtyId);
  const fq = `/dashboard/admin/qcm/faculty/${facultyId}`;
  const base = `${fq}/year/${yearId}/unit/${unitId}`;

  return (
    <DashboardShell title="QCM Content">
      <Crumbs
        trail={[
          { label: "QCM Content", href: "/dashboard/admin/qcm" },
          { label: faculty.name, href: fq },
          { label: year.label, href: `${fq}/year/${yearId}` },
          { label: unit.title, href: base },
          { label: specialty.title },
        ]}
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div>
          <h2 className="mb-3 text-lg font-semibold text-foreground">
            Lessons in {specialty.title}
          </h2>
          <ManageList
            key={lessons.map((l) => `${l.id}:${l.title}`).join("|")}
            kind="lesson"
            parentId={specialtyId}
            emptyText="No lessons yet. Add one on the right →"
            items={lessons.map((l) => ({
              id: l.id,
              href: `${base}/specialty/${specialtyId}/lesson/${l.id}`,
              title: l.title,
              meta: `${l.questionCount} question${l.questionCount === 1 ? "" : "s"}`,
              inactive: !l.isActive,
              count: l.questionCount,
            }))}
          />
        </div>
        <QuickAddForm
          label="Add a Lesson"
          placeholder="e.g., Anatomie de l'Œil"
          action={createLesson.bind(null, unitId, specialtyId)}
        />
      </div>
    </DashboardShell>
  );
}
