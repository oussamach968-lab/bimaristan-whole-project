import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { getPendingCourses } from "@/lib/instructor-loader";
import { ReviewCard } from "./review-card";

export const metadata: Metadata = { title: "Course Review — Bimaristan Admin" };

export default async function CourseReviewPage() {
  await requireRole(["super_admin", "admin"]);
  const pending = await getPendingCourses();

  return (
    <DashboardShell title="Course Review" subtitle="Pending instructor submissions">
      {pending.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-qcm-line p-12 text-center dark:border-white/15">
          <p className="font-medium text-foreground">Nothing to review</p>
          <p className="mt-1 text-sm text-qcm-muted dark:text-foreground/60">
            Courses submitted by instructors will appear here.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {pending.map((c) => (
            <ReviewCard key={c.id} course={c} />
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
