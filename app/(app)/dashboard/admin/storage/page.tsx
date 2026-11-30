import type { Metadata } from "next";
import Link from "next/link";
import { HardDrive } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { copyStats, mb } from "@/lib/storage-cleanup";
import { CleanButton } from "./clean-button";

export const metadata: Metadata = { title: "Storage — Bimaristan" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function StoragePage() {
  await requireRole(["super_admin"]);
  const stats = await copyStats();
  const files = stats.reduce((s, x) => s + x.files, 0);
  const bytes = stats.reduce((s, x) => s + x.bytes, 0);
  return (
    <DashboardShell title="Storage" subtitle="Free space in your Supabase storage">
      <Link href="/dashboard/admin" className="mb-4 inline-block text-sm font-medium text-qcm-blue">← Admin</Link>
      <section className="max-w-3xl rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10" data-testid="storage-card">
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-xl bg-red-500/10 text-red-600"><HardDrive className="size-5" aria-hidden /></span>
          <div>
            <p className="font-semibold text-foreground">Saved watermark copies</p>
            <p className="text-sm text-qcm-muted">
              The site used to save one copy of each PDF per student (with their email on it). It now makes that copy when the
              student opens the file and doesn&apos;t save it, so these old copies only take space.
            </p>
          </div>
        </div>
        <table className="mt-4 w-full text-sm">
          <tbody>
            {stats.map((s) => (
              <tr key={s.bucket} className="border-t border-qcm-line dark:border-white/10" data-testid="storage-row">
                <td className="py-2 text-foreground">{s.label}</td>
                <td className="py-2 text-right tabular-nums text-qcm-muted">{s.files.toLocaleString("en-US")} copies</td>
                <td className="py-2 text-right font-semibold tabular-nums text-foreground">{mb(s.bytes)}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-qcm-line dark:border-white/15">
              <td className="py-2 font-semibold text-foreground">Total</td>
              <td className="py-2 text-right tabular-nums text-qcm-muted">{files.toLocaleString("en-US")} copies</td>
              <td className="py-2 text-right font-bold tabular-nums text-foreground" data-testid="storage-total">{mb(bytes)}</td>
            </tr>
          </tbody>
        </table>
        <div className="mt-4">
          <CleanButton disabled={files === 0} label={files ? `Delete ${files.toLocaleString("en-US")} copies (${mb(bytes)})` : "Nothing to delete"} />
        </div>
        <p className="mt-3 text-xs text-qcm-muted">
          Your original course PDFs and ebook chapters are never deleted here. Supabase may take a little while to show the new storage size.
        </p>
      </section>
    </DashboardShell>
  );
}
