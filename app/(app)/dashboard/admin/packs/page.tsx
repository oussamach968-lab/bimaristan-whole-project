import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { getAllCoursesForAdmin } from "@/lib/instructor-loader";
import { getAllPacksForAdmin } from "@/lib/packs-loader";
import { PackBuilder } from "./pack-builder";

export const metadata: Metadata = { title: "Packs — Bimaristan Admin" };

export default async function AdminPacksPage() {
  await requireRole(["super_admin"]);
  const [courses, packs] = await Promise.all([getAllCoursesForAdmin(), getAllPacksForAdmin()]);

  return (
    <DashboardShell title="Course Packs" subtitle="Bundle courses & sell together">
      <PackBuilder
        courses={courses.map((c) => ({ id: c.id, title: c.title }))}
        packs={packs.map((p) => ({
          id: p.id,
          title: p.title,
          priceLabel: p.priceLabel,
          courses: p.courses.map((c) => ({ id: c.id, title: c.title })),
        }))}
      />
    </DashboardShell>
  );
}
