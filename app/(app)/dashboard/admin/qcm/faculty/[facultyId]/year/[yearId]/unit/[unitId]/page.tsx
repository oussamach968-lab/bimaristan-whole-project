import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { getFaculty, getYear, getUnit, getSpecialties } from "@/lib/qcm-admin-loader";
import { createSpecialty } from "@/app/(app)/dashboard/admin/qcm/actions";
import { QuickAddForm, Crumbs } from "@/app/(app)/dashboard/admin/qcm/ui";
import { ManageList } from "@/app/(app)/dashboard/admin/qcm/manage-list";

export const metadata: Metadata = { title: "Unit — QCM Content" };

export default async function UnitPage({
  params,
}: {
  params: Promise<{ facultyId: string; yearId: string; unitId: string }>;
}) {
  await requireRole(["super_admin", "admin", "mod"]);
  const { facultyId, yearId, unitId } = await params;
  const [faculty, year, unit] = await Promise.all([
    getFaculty(facultyId),
    getYear(yearId),
    getUnit(unitId),
  ]);
  if (!faculty || !year || !unit) notFound();
  const specialties = await getSpecialties(unitId);
  const base = `/dashboard/admin/qcm/faculty/${facultyId}/year/${yearId}/unit/${unitId}`;

  return (
    <DashboardShell title="QCM Content">
      <Crumbs
        trail={[
          { label: "QCM Content", href: "/dashboard/admin/qcm" },
          { label: faculty.name, href: `/dashboard/admin/qcm/faculty/${facultyId}` },
          { label: year.label, href: `/dashboard/admin/qcm/faculty/${facultyId}/year/${yearId}` },
          { label: unit.title },
        ]}
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div>
          <h2 className="mb-3 text-lg font-semibold text-foreground">
            Specialties in {unit.title}
          </h2>
          <ManageList
            key={specialties.map((s) => `${s.id}:${s.title}`).join("|")}
            kind="specialty"
            emptyText="No specialties yet. Add one on the right →"
            items={specialties.map((s) => ({
              id: s.id,
              href: `${base}/specialty/${s.id}`,
              title: s.title,
              meta: `${s.lessonCount} lesson${s.lessonCount === 1 ? "" : "s"}`,
              inactive: !s.isActive,
              count: s.lessonCount,
            }))}
          />
        </div>
        <QuickAddForm
          label="Add a Specialty"
          placeholder="e.g., Anatomie"
          action={createSpecialty.bind(null, unitId)}
        />
      </div>
    </DashboardShell>
  );
}
