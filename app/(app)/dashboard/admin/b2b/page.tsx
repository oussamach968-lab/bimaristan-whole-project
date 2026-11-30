import type { Metadata } from "next";
import Link from "next/link";
import { Briefcase, CalendarDays } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { adminDb } from "@/lib/manual-payments";
import { B2B_SHORT, dzd, type B2BKind } from "@/lib/b2b";

export const metadata: Metadata = { title: "Business requests — Bimaristan" };

type Row = { id: string; kind: B2BKind; full_name: string; wilaya: string; business_type: string; estimated_price: number; status: string; created_at: string; days: string[] | null; quantity: number | null };
const TABS = ["pending", "accepted", "paid", "refused", "cancelled", "all"] as const;
const STATUS_CLS: Record<string, string> = {
  pending: "bg-amber-500/15 text-amber-700",
  accepted: "bg-sky-500/15 text-sky-700",
  paid: "bg-qcm-teal/15 text-qcm-teal",
  refused: "bg-red-500/10 text-red-700",
  cancelled: "bg-black/5 text-qcm-muted",
};

export default async function B2BRequestsPage({ searchParams }: { searchParams: Promise<{ s?: string; k?: string }> }) {
  await requireRole(["super_admin", "admin"]);
  const sp = await searchParams;
  const tab = (TABS as readonly string[]).includes(sp.s ?? "") ? (sp.s as (typeof TABS)[number]) : "pending";
  const kind = ["instructor", "ebook", "promote", "academy"].includes(sp.k ?? "") ? (sp.k as B2BKind) : null;
  const { data } = await adminDb().from("b2b_requests").select("id, kind, full_name, wilaya, business_type, estimated_price, status, created_at, days, quantity").order("created_at", { ascending: false }).limit(500);
  const all = (data ?? []) as Row[];
  const count = (s: string) => all.filter((r) => (s === "all" || r.status === s) && (!kind || r.kind === kind)).length;
  const rows = all.filter((r) => (tab === "all" || r.status === tab) && (!kind || r.kind === kind));
  const q = (s: string, k: string | null) => `?s=${s}${k ? `&k=${k}` : ""}`;
  return (
    <DashboardShell title="Business requests" subtitle="From the “For businesses” page">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link href="/dashboard/admin" className="text-sm font-medium text-qcm-blue">← Admin</Link>
        <div className="flex gap-2">
          <a href="/business" target="_blank" rel="noreferrer" className="rounded-lg border border-qcm-line px-4 py-2 text-sm font-semibold text-foreground dark:border-white/15">Public page ↗</a>
          <Link href="/dashboard/admin/b2b/days" className="inline-flex items-center gap-2 rounded-lg bg-qcm-blue px-4 py-2 text-sm font-semibold text-white" data-testid="b2b-days-link">
            <CalendarDays className="size-4" /> Ad days calendar
          </Link>
        </div>
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        {TABS.map((s) => (
          <Link key={s} href={q(s, kind)} className={`rounded-full border px-3 py-1 text-sm font-medium capitalize ${tab === s ? "border-qcm-blue bg-qcm-blue text-white" : "border-qcm-line text-foreground dark:border-white/15"}`} data-testid={`b2b-tab-${s}`}>
            {s} ({count(s)})
          </Link>
        ))}
      </div>
      <div className="mb-5 flex flex-wrap gap-2 text-xs">
        {[null, "instructor", "ebook", "promote", "academy"].map((k) => (
          <Link key={k ?? "all"} href={q(tab, k)} className={`rounded-full px-3 py-1 font-semibold ${kind === k ? "bg-ink text-white dark:bg-white dark:text-black" : "bg-black/5 text-foreground dark:bg-white/10"}`}>
            {k ? B2B_SHORT[k as B2BKind] : "All types"}
          </Link>
        ))}
      </div>
      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-qcm-line p-10 text-center dark:border-white/15">
          <Briefcase className="mx-auto size-10 text-qcm-muted" aria-hidden />
          <p className="mt-3 font-medium text-foreground">Nothing here</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/dashboard/admin/b2b/${r.id}`} className="flex flex-wrap items-center gap-3 rounded-xl border border-qcm-line bg-card p-4 hover:border-qcm-blue dark:border-white/10" data-testid="b2b-row">
                <span className="rounded bg-black/5 px-2 py-0.5 text-xs font-bold text-foreground dark:bg-white/10">{B2B_SHORT[r.kind]}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-foreground">{r.full_name}</span>
                  <span className="block text-xs text-qcm-muted">
                    {r.business_type} · {r.wilaya.replace(/^\d+ - /, "")}
                    {r.kind === "promote" && r.days?.length ? ` · ${r.days.length} day(s) from ${String(r.days[0]).slice(0, 10)}` : r.quantity ? ` · ${r.quantity}` : ""}
                  </span>
                </span>
                <span className="font-mono text-sm text-foreground">{dzd(r.estimated_price)}</span>
                <span className={`rounded px-2 py-0.5 text-xs font-semibold capitalize ${STATUS_CLS[r.status] ?? ""}`}>{r.status}</span>
                <span className="text-xs text-qcm-muted">{new Date(r.created_at).toLocaleDateString("fr-DZ")}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </DashboardShell>
  );
}
