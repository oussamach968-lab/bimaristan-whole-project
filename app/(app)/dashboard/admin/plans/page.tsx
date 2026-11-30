import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { getSubFaculties, getSubYears, DURATION_LABEL, type PlanDuration } from "@/lib/subscription-loader";
import { CreatePlanForm } from "./create-plan-form";

export const metadata: Metadata = { title: "Plans — Bimaristan Admin" };

export default async function PlansPage() {
  await requireRole(["super_admin", "admin"]);
  const supabase = await createClient();

  const [faculties, years, { data: planRows }] = await Promise.all([
    getSubFaculties(),
    getSubYears(),
    supabase
      .from("qcm_plans")
      .select("id, faculty_id, year_id, duration, price, is_active")
      .order("created_at", { ascending: false }),
  ]);

  const facultyName = new Map(faculties.map((f) => [f.id, f.name]));
  const yearLabel = new Map(years.map((y) => [y.id, y.label]));
  const plans = (planRows ?? []) as unknown as {
    id: string; faculty_id: string; year_id: string; duration: PlanDuration; price: number | string; is_active: boolean;
  }[];

  return (
    <DashboardShell title="Subscription Plans">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div>
          <h2 className="mb-3 text-lg font-semibold text-foreground">
            Plans ({plans.length})
          </h2>
          {plans.length === 0 ? (
            <p className="rounded-xl border border-dashed border-qcm-line p-8 text-center text-sm text-qcm-muted dark:border-white/15 dark:text-muted-foreground">
              No plans yet. Create one on the right →
            </p>
          ) : (
            <div className="overflow-hidden rounded-xl border border-qcm-line dark:border-white/10">
              <table className="w-full text-sm">
                <thead className="bg-black/5 text-left dark:bg-white/5">
                  <tr>
                    <th className="p-3 font-semibold">Faculty</th>
                    <th className="p-3 font-semibold">Year</th>
                    <th className="p-3 font-semibold">Duration</th>
                    <th className="p-3 text-right font-semibold">Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-qcm-line dark:divide-white/10">
                  {plans.map((p) => (
                    <tr key={p.id}>
                      <td className="p-3 text-foreground">{facultyName.get(p.faculty_id) ?? "—"}</td>
                      <td className="p-3 text-foreground">{yearLabel.get(p.year_id) ?? "—"}</td>
                      <td className="p-3 text-foreground">{DURATION_LABEL[p.duration]}</td>
                      <td className="p-3 text-right font-semibold text-foreground">
                        {Number(p.price).toLocaleString()} DZD
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <CreatePlanForm faculties={faculties} years={years} />
      </div>
    </DashboardShell>
  );
}
