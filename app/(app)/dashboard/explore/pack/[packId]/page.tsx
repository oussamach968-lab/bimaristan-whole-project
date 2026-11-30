import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen, Check } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireUser } from "@/lib/supabase/auth";
import { getPack } from "@/lib/packs-loader";
import { PackBuy } from "./pack-buy";

import { T } from "@/components/i18n/lang-provider";
export const metadata: Metadata = { title: "Course Pack — Bimaristan" };

export default async function PackPage({
  params,
}: {
  params: Promise<{ packId: string }>;
}) {
  await requireUser();
  const { packId } = await params;
  const pack = await getPack(packId);
  if (!pack) notFound();

  const isFree = pack.price <= 0;

  return (
    <DashboardShell title="Course Pack">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          <div className="aspect-[2/1] w-full overflow-hidden rounded-2xl bg-gradient-to-br from-qcm-blue/30 to-qcm-tintbg">
            {pack.thumbnailUrl && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={pack.thumbnailUrl} alt="" className="size-full object-cover" />
            )}
          </div>
          <h1 className="mt-6 text-3xl font-bold text-foreground"><T>{pack.title}</T></h1>
          {pack.description && (
            <p className="mt-2 text-qcm-muted dark:text-foreground/70"><T>{pack.description}</T></p>
          )}

          <h2 className="mt-8 text-lg font-semibold text-foreground">
            {pack.courseCount} <T>course</T><T>{pack.courseCount === 1 ? "" : "s"}</T> <T>included</T>
          </h2>
          <ul className="mt-3 space-y-2">
            {pack.courses.map((c) => (
              <li key={c.id} className="flex items-center gap-3 rounded-lg border border-qcm-line bg-card p-3 dark:border-white/10">
                <span className="flex size-8 items-center justify-center rounded-lg bg-qcm-blue/10 text-qcm-blue">
                  <BookOpen className="size-4" />
                </span>
                <Link href={`/dashboard/courses/${c.slug ?? c.id}`} className="text-sm font-medium text-foreground hover:text-qcm-blue">
                  <T>{c.title}</T>
                </Link>
              </li>
            ))}
          </ul>
        </div>

        {/* Buy box */}
        <aside className="h-fit rounded-2xl border border-qcm-line bg-card p-6 dark:border-white/10 lg:sticky lg:top-6">
          <p className="text-3xl font-bold text-foreground">{isFree ? <T>{"Free"}</T> : pack.priceLabel}</p>
          <p className="mt-1 text-sm text-qcm-muted dark:text-foreground/60">
            <T>Unlocks all </T>{pack.courseCount} <T>courses.</T>
          </p>
          <ul className="mt-4 space-y-1.5">
            {pack.courses.slice(0, 5).map((c) => (
              <li key={c.id} className="flex items-center gap-2 text-sm text-foreground">
                <Check className="size-4 text-qcm-teal" /> <T>{c.title}</T>
              </li>
            ))}
          </ul>
          <div className="mt-6">
            <PackBuy packId={pack.id} isFree={isFree} />
          </div>
        </aside>
      </div>
    </DashboardShell>
  );
}
