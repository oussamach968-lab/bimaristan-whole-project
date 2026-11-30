import type { Metadata } from "next";
import Link from "next/link";
import { Calculator, Plus } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { adminDb } from "@/lib/manual-payments";
import { CALC_COLS, type CalcRow } from "@/lib/exam-calc-db";

export const metadata: Metadata = { title: "Exam calculators — Bimaristan" };

export default async function AdminCalcsPage() {
  await requireRole(["admin", "super_admin"]);
  const { data } = await adminDb().from("exam_calculators").select(CALC_COLS).order("updated_at", { ascending: false });
  const rows = (data ?? []) as CalcRow[];
  return (
    <DashboardShell title="Exam calculators" subtitle="Open to everyone, no account needed">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href="/dashboard/admin" className="text-sm font-medium text-qcm-blue">← Admin</Link>
        <div className="flex gap-2">
          <a href="/exam-calculator" target="_blank" rel="noreferrer" className="rounded-lg border border-qcm-line px-4 py-2 text-sm font-semibold text-foreground dark:border-white/15">Public page ↗</a>
          <Link href="/dashboard/admin/exam-calculators/new" className="inline-flex items-center gap-2 rounded-lg bg-qcm-blue px-4 py-2 text-sm font-semibold text-white" data-testid="new-calc">
            <Plus className="size-4" /> New exam
          </Link>
        </div>
      </div>
      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-qcm-line p-10 text-center dark:border-white/15">
          <Calculator className="mx-auto size-10 text-qcm-muted" aria-hidden />
          <p className="mt-3 font-medium text-foreground">No exam calculators yet</p>
          <p className="mt-1 text-sm text-qcm-muted">Add an exam and paste its correction.</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/dashboard/admin/exam-calculators/${r.id}`} className="flex flex-wrap items-center gap-3 rounded-xl border border-qcm-line bg-card p-4 hover:border-qcm-blue dark:border-white/10" data-testid="calc-row">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-foreground">{r.title}</span>
                  <span className="block text-xs text-qcm-muted">
                    {[r.university, r.study_year, r.exam_year, r.session].filter(Boolean).join(" · ")} · {r.kind.toUpperCase()} · {r.answers.length} questions
                  </span>
                </span>
                <span className="text-xs text-qcm-muted">{r.uses} uses</span>
                <span className={`rounded px-2 py-0.5 text-xs font-semibold ${r.status === "published" ? "bg-qcm-teal/15 text-qcm-teal" : "bg-black/5 text-qcm-muted"}`}>{r.status === "published" ? "Published" : "Draft"}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </DashboardShell>
  );
}
