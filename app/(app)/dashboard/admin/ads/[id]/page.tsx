import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { UUID_RE, adminDb } from "@/lib/manual-payments";
import { AD_COLS, type AdRow } from "@/lib/ads";
import { AdForm } from "../ad-form";

export const metadata: Metadata = { title: "Ad — Bimaristan" };

export default async function EditAdPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(["admin", "super_admin"]);
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const { data } = await adminDb().from("ads").select(AD_COLS).eq("id", id).maybeSingle();
  const a = data as AdRow | null;
  if (!a) notFound();
  const rate = a.views ? `${((a.clicks / a.views) * 100).toFixed(1)}%` : "—";
  return (
    <DashboardShell title={a.advertiser} subtitle="Ad">
      <Link href="/dashboard/admin/ads" className="mb-4 inline-block text-sm font-medium text-qcm-blue">← Ads</Link>
      <dl className="mb-5 grid max-w-3xl grid-cols-3 gap-2 text-center">
        {[
          ["Views", a.views.toLocaleString("en-US")],
          ["Clicks", a.clicks.toLocaleString("en-US")],
          ["Click rate", rate],
        ].map(([l, v]) => (
          <div key={l} className="rounded-xl border border-qcm-line bg-card p-3 dark:border-white/10">
            <dd className="text-2xl font-black text-foreground">{v}</dd>
            <dt className="text-xs text-qcm-muted">{l}</dt>
          </div>
        ))}
      </dl>
      <div className="max-w-3xl">
        <AdForm
          initial={{
            id: a.id,
            advertiser: a.advertiser,
            title: a.title,
            linkUrl: a.link_url,
            placements: a.placements,
            startsAt: a.starts_at,
            endsAt: a.ends_at,
            active: a.active,
            hasImage: !!a.image_path,
            hasMobile: !!a.image_mobile_path,
            v: (a.image_mobile_path ?? "") + (a.image_path ?? ""),
          }}
        />
      </div>
    </DashboardShell>
  );
}
