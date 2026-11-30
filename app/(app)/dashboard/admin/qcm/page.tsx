import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { getFaculties } from "@/lib/qcm-admin-loader";
import { createFaculty } from "./actions";
import { QuickAddForm, DrillList, Crumbs } from "./ui";

export const metadata: Metadata = { title: "QCM Content — Bimaristan Admin" };

export default async function QcmContentPage() {
  await requireRole(["super_admin", "admin", "mod"]);
  const faculties = await getFaculties();

  return (
    <DashboardShell title="QCM Content">
      <Crumbs trail={[{ label: "QCM Content" }]} />
      <p className="mb-6 max-w-2xl text-qcm-muted dark:text-foreground/70">
        Organize your question bank: create a <strong>Faculty</strong>, add its
        <strong> Years</strong>, then Units → Specialties → Lessons → Questions.
      </p>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div>
          <h2 className="mb-3 text-lg font-semibold text-foreground">Faculties</h2>
          <DrillList
            emptyText="No faculties yet. Create your first one on the right →"
            items={faculties.map((f) => ({
              id: f.id,
              href: `/dashboard/admin/qcm/faculty/${f.id}`,
              title: f.name,
              meta: `${f.yearCount} years`,
              inactive: !f.isActive,
            }))}
          />
        </div>
        <QuickAddForm
          label="Add a Faculty"
          placeholder="e.g., Médecine"
          action={createFaculty}
        />
      </div>
    </DashboardShell>
  );
}
