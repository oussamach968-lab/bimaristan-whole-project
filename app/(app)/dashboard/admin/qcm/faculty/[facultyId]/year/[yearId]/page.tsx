import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { getFaculty, getYear, getUnitsByYear } from "@/lib/qcm-admin-loader";
import { createUnit } from "@/app/(app)/dashboard/admin/qcm/actions";
import { QuickAddForm, DrillList, Crumbs } from "@/app/(app)/dashboard/admin/qcm/ui";

export const metadata: Metadata = { title: "Year — QCM Content" };

export default async function YearPage({
  params,
}: {
  params: Promise<{ facultyId: string; yearId: string }>;
}) {
  await requireRole(["super_admin", "admin", "mod"]);
  const { facultyId, yearId } = await params;
  const [faculty, year] = await Promise.all([getFaculty(facultyId), getYear(yearId)]);
  if (!faculty || !year) notFound();
  const units = await getUnitsByYear(yearId);

  return (
    <DashboardShell title="QCM Content">
      <Crumbs
        trail={[
          { label: "QCM Content", href: "/dashboard/admin/qcm" },
          { label: faculty.name, href: `/dashboard/admin/qcm/faculty/${facultyId}` },
          { label: year.label },
        ]}
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div>
          <h2 className="mb-3 text-lg font-semibold text-foreground">Units in {year.label}</h2>
          <DrillList
            emptyText="No units yet. Add one on the right →"
            items={units.map((u) => ({
              id: u.id,
              href: `/dashboard/admin/qcm/faculty/${facultyId}/year/${yearId}/unit/${u.id}`,
              title: u.title,
              meta: `${u.specialtyCount} specialties`,
              inactive: !u.isActive,
            }))}
          />
        </div>
        <QuickAddForm
          label="Add a Unit"
          placeholder="e.g., Unité 4"
          action={createUnit.bind(null, yearId)}
        />
      </div>
    </DashboardShell>
  );
}
