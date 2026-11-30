import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { UUID_RE } from "@/lib/manual-payments";
import { calcById } from "@/lib/exam-calc-db";
import { correctionToText } from "@/lib/exam-calc";
import { CalcForm } from "../calc-form";

export const metadata: Metadata = { title: "Exam calculator — Bimaristan" };

export default async function EditCalcPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(["admin", "super_admin"]);
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const c = await calcById(id);
  if (!c) notFound();
  return (
    <DashboardShell title={c.title} subtitle={`Exam calculator · used ${c.uses} times`}>
      <Link href="/dashboard/admin/exam-calculators" className="mb-4 inline-block text-sm font-medium text-qcm-blue">← Exam calculators</Link>
      <div className="max-w-3xl">
        <CalcForm
          initial={{
            id: c.id,
            title: c.title,
            university: c.university,
            studyYear: c.study_year,
            module: c.module,
            session: c.session,
            examYear: c.exam_year,
            kind: c.kind,
            choices: c.choices,
            correction: correctionToText(c.answers),
            status: c.status,
            slug: c.slug,
          }}
        />
      </div>
    </DashboardShell>
  );
}
