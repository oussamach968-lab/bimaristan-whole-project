import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { getAllCoursesForAdmin } from "@/lib/instructor-loader";
import { CourseAdminRow } from "./course-admin-row";

export const metadata: Metadata = { title: "Courses — Bimaristan Admin" };

export default async function AdminCoursesPage() {
  await requireRole(["super_admin"]);
  const courses = await getAllCoursesForAdmin();

  return (
    <DashboardShell title="All Courses" subtitle="Manage every course">
      <div className="overflow-hidden rounded-xl border border-qcm-line bg-card dark:border-white/10">
        {courses.length === 0 ? (
          <p className="p-6 text-sm text-qcm-muted dark:text-foreground/60">No courses yet.</p>
        ) : (
          <ul className="divide-y divide-qcm-line dark:divide-white/10">
            {courses.map((c) => (
              <CourseAdminRow key={c.id} course={c} />
            ))}
          </ul>
        )}
      </div>
    </DashboardShell>
  );
}
