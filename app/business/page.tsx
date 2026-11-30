import type { Metadata } from "next";

import { CalcHeader } from "@/components/exam-calc/calc-header";
import { BusinessHub } from "@/components/business/business-hub";
import { T } from "@/components/i18n/lang-provider";
import { promoCalendar } from "@/lib/b2b-db";
import { B2B_KINDS, type B2BKind } from "@/lib/b2b";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "For businesses — Bimaristan",
  description: "Teach, publish your ebook, promote your business or bring your academy to Bimaristan, the platform of Algerian medical students.",
};

export default async function BusinessPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams;
  const days = await promoCalendar().catch(() => []);
  const initial = B2B_KINDS.includes(type as B2BKind) ? (type as B2BKind) : null;
  return (
    <>
      <CalcHeader showAd={false} />
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <p className="text-sm font-semibold uppercase tracking-wide text-qcm-blue"><T>For businesses</T></p>
        <h1 className="mt-1 text-3xl font-extrabold text-foreground sm:text-4xl"><T>Grow with Bimaristan</T></h1>
        <p className="mt-2 max-w-2xl text-qcm-muted">
          <T>Reach thousands of Algerian medical students. Choose what you want to do, see the prices, and send your request: we contact you to set everything up.</T>
        </p>
        <div className="mt-8"><BusinessHub days={days} initial={initial} /></div>
      </main>
    </>
  );
}
