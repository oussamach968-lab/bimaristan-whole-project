import type { Metadata } from "next";

import { CalcHeader } from "@/components/exam-calc/calc-header";
import { CalcSearch } from "@/components/exam-calc/calc-search";
import { T } from "@/components/i18n/lang-provider";
import { publishedCalcs } from "@/lib/exam-calc-db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Exam calculator — Bimaristan",
  description: "Find your exam, enter your answers and see your mark out of 20. Free, no account needed.",
};

export default async function ExamCalculatorPage() {
  const calcs = await publishedCalcs().catch(() => []);
  return (
    <>
      <CalcHeader />
      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-extrabold text-foreground sm:text-4xl"><T>Exam calculator</T></h1>
        <p className="mt-2 max-w-2xl text-qcm-muted">
          <T>Find your exam, enter the answers you gave and see your mark out of 20 right away. Free, no account needed.</T>
        </p>
        <div className="mt-8"><CalcSearch calcs={calcs} /></div>
      </main>
    </>
  );
}
