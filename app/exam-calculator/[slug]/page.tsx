import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CalcHeader } from "@/components/exam-calc/calc-header";
import { CalcRunner } from "@/components/exam-calc/calc-runner";
import { T } from "@/components/i18n/lang-provider";
import { calcBySlug } from "@/lib/exam-calc-db";

export const dynamic = "force-dynamic";

const ok = (s: string) => /^[a-z0-9-]{1,90}$/.test(s);

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const c = ok(slug) ? await calcBySlug(slug) : null;
  return { title: c && c.status === "published" ? `${c.title} — Exam calculator` : "Exam calculator — Bimaristan" };
}

export default async function CalcPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = ok(slug) ? await calcBySlug(slug) : null;
  if (!c || c.status !== "published") notFound();
  const sub = [c.university, c.study_year, c.module, c.exam_year].filter(Boolean).join(" · ");
  return (
    <>
      <CalcHeader />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <Link href="/exam-calculator" className="text-sm font-medium text-qcm-blue">← <T>All exams</T></Link>
        <h1 className="mt-2 text-2xl font-extrabold text-foreground sm:text-3xl" data-testid="calc-h1">{c.title}</h1>
        <p className="mt-1 text-sm text-qcm-muted">
          {sub}
          {sub ? " · " : ""}
          {c.kind === "mcq" ? <T>MCQ</T> : <T>SCQ</T>} · {c.answers.length} <T>questions</T>
          {c.session === "rattrapage" ? <> · <T>Rattrapage</T></> : null}
        </p>
        <div className="mt-6">
          {/* only the number of questions goes to the browser; the correction stays on the server */}
          <CalcRunner slug={c.slug} kind={c.kind} choices={c.choices} questions={c.answers.length} />
        </div>
      </main>
    </>
  );
}
