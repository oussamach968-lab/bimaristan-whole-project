import type { Metadata } from "next";
import Link from "next/link";
import { Megaphone, Plus } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { adminDb } from "@/lib/manual-payments";
import { AD_COLS, AD_PLACEMENTS, isLive, type AdRow } from "@/lib/ads";
import { adRotateSeconds } from "@/lib/b2b-db";
import { RotateSetting } from "./rotate-setting";

export const metadata: Metadata = { title: "Ads — Bimaristan" };

function status(a: AdRow): { label: string; cls: string } {
  const day = new Date().toISOString().slice(0, 10);
  if (!a.active) return { label: "Paused", cls: "bg-black/5 text-qcm-muted" };
  if (a.ends_at && a.ends_at < day) return { label: "Ended", cls: "bg-black/5 text-qcm-muted" };
  if (a.starts_at && a.starts_at > day) return { label: "Scheduled", cls: "bg-amber-500/15 text-amber-700" };
  return isLive(a) ? { label: "Running", cls: "bg-qcm-teal/15 text-qcm-teal" } : { label: "No picture", cls: "bg-red-500/10 text-red-700" };
}

export default async function AdminAdsPage() {
  await requireRole(["admin", "super_admin"]);
  const { data } = await adminDb().from("ads").select(AD_COLS).order("created_at", { ascending: false });
  const rows = (data ?? []) as AdRow[];
  const seconds = await adRotateSeconds();
  const fmt = (n: number) => n.toLocaleString("en-US");
  return (
    <DashboardShell title="Ads" subtitle="Banners on the dashboard and the exam calculator">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href="/dashboard/admin" className="text-sm font-medium text-qcm-blue">← Admin</Link>
        <Link href="/dashboard/admin/ads/new" className="inline-flex items-center gap-2 rounded-lg bg-qcm-blue px-4 py-2 text-sm font-semibold text-white" data-testid="new-ad">
          <Plus className="size-4" /> New ad
        </Link>
      </div>
      <RotateSetting seconds={seconds} />
      <p className="mb-4 text-sm text-qcm-muted">
        Ads in the same place take turns in a loop (the time above), on the dashboard banner and on the exam calculator strip. Views count once per visit, when at least half the banner is on screen; clicks count every time. Admins' own visits are not counted.
      </p>
      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-qcm-line p-10 text-center dark:border-white/15">
          <Megaphone className="mx-auto size-10 text-qcm-muted" aria-hidden />
          <p className="mt-3 font-medium text-foreground">No ads yet</p>
          <p className="mt-1 text-sm text-qcm-muted">Add an advertiser&apos;s banner, its link and the dates they paid for.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-qcm-line dark:border-white/10">
          <table className="w-full text-sm">
            <thead className="bg-black/5 text-left text-xs uppercase text-qcm-muted dark:bg-white/5">
              <tr>
                <th className="px-3 py-2">Advertiser</th>
                <th className="px-3 py-2">Where</th>
                <th className="px-3 py-2">Dates</th>
                <th className="px-3 py-2 text-right">Views</th>
                <th className="px-3 py-2 text-right">Clicks</th>
                <th className="px-3 py-2 text-right">Click rate</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => {
                const st = status(a);
                return (
                  <tr key={a.id} className="border-t border-qcm-line dark:border-white/10" data-testid="ad-row">
                    <td className="px-3 py-2">
                      <Link href={`/dashboard/admin/ads/${a.id}`} className="font-semibold text-qcm-blue">{a.advertiser}</Link>
                      {a.title && <span className="block text-xs text-qcm-muted">{a.title}</span>}
                    </td>
                    <td className="px-3 py-2 text-xs">{a.placements.map((p) => AD_PLACEMENTS.find((x) => x.id === p)?.label ?? p).join(", ")}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs">{a.starts_at ?? "now"} → {a.ends_at ?? "no end"}</td>
                    <td className="px-3 py-2 text-right font-mono" data-testid="ad-views">{fmt(a.views)}</td>
                    <td className="px-3 py-2 text-right font-mono" data-testid="ad-clicks">{fmt(a.clicks)}</td>
                    <td className="px-3 py-2 text-right font-mono">{a.views ? `${((a.clicks / a.views) * 100).toFixed(1)}%` : "—"}</td>
                    <td className="px-3 py-2"><span className={`rounded px-2 py-0.5 text-xs font-semibold ${st.cls}`} data-testid="ad-status">{st.label}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </DashboardShell>
  );
}
