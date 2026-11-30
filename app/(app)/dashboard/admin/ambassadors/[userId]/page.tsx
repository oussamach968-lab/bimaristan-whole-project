import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { UUID_RE, adminDb } from "@/lib/manual-payments";
import { ambassadorDetails, ambassadorOf, siteBase } from "@/lib/ambassadors";
import { CopyBox } from "@/components/ambassador/copy-box";
import { DURATION_LABEL, type PlanDuration } from "@/lib/subscription-types";
import { EditAmbassador, GrantToggle, NewGrant, PayButton } from "./manage";

export const metadata: Metadata = { title: "Ambassador — Bimaristan" };
export const dynamic = "force-dynamic";
const dzd = (n: number) => `${Math.round(n).toLocaleString("fr-DZ").replace(/ | /g, " ")} DA`;

export default async function AmbassadorAdminPage({ params }: { params: Promise<{ userId: string }> }) {
  await requireRole(["super_admin", "admin"]);
  const { userId } = await params;
  if (!UUID_RE.test(userId)) notFound();
  const amb = await ambassadorOf(userId);
  if (!amb) notFound();
  const db = adminDb();
  const [{ data: u }, d, base] = await Promise.all([db.from("users").select("full_name, email").eq("id", userId).maybeSingle(), ambassadorDetails(userId), siteBase()]);
  const user = u as { full_name: string | null; email: string | null } | null;
  const ids = Array.from(new Set(d.refs.map((r) => r.student_id)));
  const { data: st } = ids.length ? await db.from("users").select("id, full_name, email").in("id", ids) : { data: [] };
  const sname = new Map(((st ?? []) as { id: string; full_name: string | null; email: string | null }[]).map((x) => [x.id, x.full_name || x.email || "—"]));
  return (
    <DashboardShell title={user?.full_name || user?.email || "Ambassador"} subtitle={`Ambassador · ${amb.code}`}>
      <Link href="/dashboard/admin/ambassadors" className="mb-4 inline-block text-sm font-medium text-qcm-blue">← Ambassadors</Link>
      <div className="grid max-w-5xl gap-4">
        <div className="grid gap-3 sm:grid-cols-4">
          {[["Students", String(d.stats.students)], ["Earned", dzd(d.stats.earned)], ["Paid", dzd(d.stats.paid)], ["To pay", dzd(d.stats.owed)]].map(([l, v]) => (
            <div key={l} className="rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10" data-testid={`admin-amb-${l.toLowerCase().replace(/ /g, "-")}`}>
              <p className="text-xl font-black tabular-nums text-foreground">{v}</p><p className="text-xs text-qcm-muted">{l}</p>
            </div>
          ))}
        </div>
        {d.stats.owed > 0 && <section className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10"><PayButton userId={userId} owed={dzd(d.stats.owed)} /></section>}
        <section className="grid gap-2 rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10">
          <p className="font-semibold text-foreground">Link and code</p>
          <CopyBox value={`${base}/r/${amb.code}`} />
          <CopyBox value={amb.code} big />
        </section>
        <EditAmbassador userId={userId} code={amb.code} linkPct={amb.link_pct} codePct={amb.code_pct} active={amb.active} />
        <NewGrant userId={userId} />
        {d.grants.length > 0 && (
          <section className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10" data-testid="admin-grants">
            <p className="font-semibold text-foreground">Prepaid links</p>
            <ul className="mt-2 flex flex-col gap-3">
              {d.grants.map((g) => (
                <li key={g.id} className="border-t border-qcm-line pt-3 first:border-t-0 first:pt-0 dark:border-white/10" data-testid="admin-grant">
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <strong>{DURATION_LABEL[g.duration as PlanDuration]}</strong> · <span data-testid="admin-grant-used">{g.used}/{g.seats} used</span>
                    {g.expires_at && <span className="text-qcm-muted">until {g.expires_at}</span>}
                    {g.note && <span className="text-qcm-muted">· {g.note}</span>}
                    {!g.active && <span className="rounded bg-black/5 px-1.5 text-xs">closed</span>}
                    <span className="ml-auto"><GrantToggle grantId={g.id} userId={userId} active={g.active} /></span>
                  </p>
                  <div className="mt-2"><CopyBox value={`${base}/g/${g.token}`} testId="admin-grant-link" /></div>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10">
          <p className="font-semibold text-foreground">Subscriptions credited</p>
          {d.refs.length === 0 ? <p className="mt-2 text-sm text-qcm-muted">None yet.</p> : (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-sm" data-testid="admin-refs">
                <thead className="text-left text-xs uppercase text-qcm-muted"><tr><th className="py-1 pr-2">Date</th><th className="py-1 pr-2">Student</th><th className="py-1 pr-2">Via</th><th className="py-1 pr-2 text-right">Paid</th><th className="py-1 pr-2 text-right">Commission</th><th className="py-1">Status</th></tr></thead>
                <tbody>
                  {d.refs.map((r) => (
                    <tr key={r.id} className="border-t border-qcm-line dark:border-white/10">
                      <td className="py-1.5 pr-2 whitespace-nowrap">{new Date(r.created_at).toLocaleDateString("fr-DZ")}</td>
                      <td className="py-1.5 pr-2">{sname.get(r.student_id)}</td>
                      <td className="py-1.5 pr-2">{r.source} ({r.pct}%)</td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">{dzd(r.amount)}</td>
                      <td className="py-1.5 pr-2 text-right font-semibold tabular-nums">{dzd(r.commission)}</td>
                      <td className="py-1.5">{r.payout_id ? "paid" : "to pay"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </DashboardShell>
  );
}
