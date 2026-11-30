import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { getFaculty, getYears } from "@/lib/qcm-admin-loader";
import { createYear } from "@/app/(app)/dashboard/admin/qcm/actions";
import { QuickAddForm, DrillList, Crumbs } from "@/app/(app)/dashboard/admin/qcm/ui";
import { YearReorder } from "./year-reorder";

export const metadata: Metadata = { title: "Faculty — QCM Content" };

export default async function FacultyPage({ params }: { params: Promise<{ facultyId: string }> }) {
  await requireRole(["super_admin", "admin", "mod"]);
  const { facultyId } = await params;
  const faculty = await getFaculty(facultyId);
  if (!faculty) notFound();
  const years = await getYears(facultyId);

  return (
    <DashboardShell title="QCM Content">
      <Crumbs trail={[{ label: "QCM Content", href: "/dashboard/admin/qcm" }, { label: faculty.name }]} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div>
          <h2 className="mb-3 text-lg font-semibold text-foreground">Years in {faculty.name}</h2>
          {years.length === 0 ? (
            <p className="text-sm text-qcm-muted dark:text-muted-foreground">No years yet. Add one on the right →</p>
          ) : (
            <YearReorder
              facultyId={facultyId}
              initialYears={years.map((y) => ({
                id: y.id,
                label: y.label,
                unitCount: y.unitCount,
                isActive: y.isActive,
              }))}
            />
          )}
        </div>
        <QuickAddForm
          label="Add a Year"
          placeholder="e.g., 2ème année"
          withYear
          action={createYear.bind(null, facultyId)}
        />
      </div>
    </DashboardShell>
  );
}
