import type { Metadata } from "next";
import { Gift, Heart, Link2, Wallet } from "lucide-react";
import { notFound } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireUser } from "@/lib/supabase/auth";
import { T } from "@/components/i18n/lang-provider";
import { ambassadorDetails, ambassadorOf, siteBase } from "@/lib/ambassadors";
import { CopyBox } from "@/components/ambassador/copy-box";
import { DURATION_LABEL, type PlanDuration } from "@/lib/subscription-types";

export const metadata: Metadata = { title: "Ambassador — Bimaristan" };
export const dynamic = "force-dynamic";

const dzd = (n: number) => `${Math.round(n).toLocaleString("fr-DZ").replace(/ | /g, " ")} DA`;

export default async function AmbassadorPage() {
  const me = await requireUser();
  const amb = await ambassadorOf(me.id);
  if (!amb) notFound();
  const [{ refs, grants, payouts, stats }, base] = await Promise.all([ambassadorDetails(me.id), siteBase()]);
  const link = `${base}/r/${amb.code}`;
  return (
    <DashboardShell title="Ambassador" subtitle="Bring students, earn on their subscriptions">
      {!amb.active && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200" data-testid="amb-paused"><T>Your ambassador account is paused: new subscriptions are not credited for now.</T></p>}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-qcm-line bg-card p-5 dark:border-white/10">
          <p className="flex items-center gap-2 font-semibold text-foreground"><Link2 className="size-4 text-qcm-blue" aria-hidden /><T>Your link</T> <span className="rounded bg-qcm-blue/10 px-1.5 py-0.5 text-xs font-bold text-qcm-blue">{amb.link_pct}%</span></p>
          <p className="mt-1 text-sm text-qcm-muted"><T>Share it: when someone subscribes to the MCQs after opening it (within 30 days), you earn this share of what they pay.</T></p>
          <div className="mt-3"><CopyBox value={link} testId="amb-link" /></div>
        </section>
        <section className="rounded-2xl border border-qcm-line bg-card p-5 dark:border-white/10">
          <p className="flex items-center gap-2 font-semibold text-foreground"><Heart className="size-4 text-rose-500" aria-hidden /><T>Your code</T> <span className="rounded bg-rose-500/10 px-1.5 py-0.5 text-xs font-bold text-rose-600">{amb.code_pct}%</span></p>
          <p className="mt-1 text-sm text-qcm-muted"><T>Students type it in the “Ambassador code” box when they subscribe. Their price stays the same.</T></p>
          <div className="mt-3"><CopyBox value={amb.code} testId="amb-code" big /></div>
        </section>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="amb-stats">
        {[
          ["Students", String(stats.students), "amb-students"],
          ["Earned", dzd(stats.earned), "amb-earned"],
          ["Paid to you", dzd(stats.paid), "amb-paid"],
          ["To receive", dzd(stats.owed), "amb-owed"],
        ].map(([l, v, id]) => (
          <div key={l} className="rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10" data-testid={id}>
            <dd className="text-xl font-black tabular-nums text-foreground">{v}</dd>
            <dt className="text-xs text-qcm-muted"><T>{l}</T></dt>
          </div>
        ))}
      </dl>

      {grants.length > 0 && (
        <section className="mt-6" data-testid="amb-grants">
          <h2 className="flex items-center gap-2 text-lg font-bold text-foreground"><Gift className="size-5 text-rose-500" aria-hidden /><T>Your prepaid links</T></h2>
          <p className="text-sm text-qcm-muted"><T>Each link holds free subscriptions: the first students who open it get one.</T></p>
          <ul className="mt-3 flex flex-col gap-3">
            {grants.map((g) => {
              const open = g.active && g.used < g.seats && !(g.expires_at && g.expires_at < new Date().toISOString().slice(0, 10));
              return (
                <li key={g.id} className="rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10" data-testid="amb-grant">
                  <p className="text-sm font-semibold text-foreground">
                    <T>{DURATION_LABEL[g.duration as PlanDuration]}</T> · {g.used}/{g.seats} <T>used</T>
                    {!open && <span className="ml-2 rounded bg-black/5 px-1.5 py-0.5 text-xs text-qcm-muted dark:bg-white/10"><T>closed</T></span>}
                    {g.expires_at && <span className="ml-2 text-xs font-normal text-qcm-muted"><T>until</T> {g.expires_at}</span>}
                  </p>
                  {open && <div className="mt-2"><CopyBox value={`${base}/g/${g.token}`} testId="amb-grant-link" /></div>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="mt-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-foreground"><Wallet className="size-5 text-qcm-teal" aria-hidden /><T>Your subscribers</T></h2>
        {refs.length === 0 ? (
          <p className="mt-2 rounded-xl border border-dashed border-qcm-line p-6 text-center text-sm text-qcm-muted dark:border-white/15" data-testid="amb-none"><T>No subscriptions yet. Share your link or your code!</T></p>
        ) : (
          <div className="mt-2 overflow-x-auto rounded-xl border border-qcm-line dark:border-white/10">
            <table className="w-full text-sm" data-testid="amb-refs">
              <thead className="bg-black/5 text-left text-xs uppercase text-qcm-muted dark:bg-white/5">
                <tr><th className="px-3 py-2"><T>Date</T></th><th className="px-3 py-2"><T>Subscription</T></th><th className="px-3 py-2"><T>Via</T></th><th className="px-3 py-2 text-right"><T>Paid</T></th><th className="px-3 py-2 text-right"><T>You earn</T></th><th className="px-3 py-2"><T>Status</T></th></tr>
              </thead>
              <tbody>
                {refs.map((r) => (
                  <tr key={r.id} className="border-t border-qcm-line dark:border-white/10" data-testid="amb-ref">
                    <td className="whitespace-nowrap px-3 py-2">{new Date(r.created_at).toLocaleDateString("fr-DZ")}</td>
                    <td className="px-3 py-2">{r.title}</td>
                    <td className="px-3 py-2"><T>{r.source === "link" ? "Link" : "Code"}</T> ({r.pct}%)</td>
                    <td className="px-3 py-2 text-right tabular-nums">{dzd(r.amount)}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{dzd(r.commission)}</td>
                    <td className="px-3 py-2">{r.payout_id ? <span className="text-qcm-teal"><T>Paid</T></span> : <span className="text-amber-700"><T>To receive</T></span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {payouts.length > 0 && (
          <p className="mt-3 text-xs text-qcm-muted">
            <T>Payments received:</T> {payouts.map((p) => `${new Date(p.created_at).toLocaleDateString("fr-DZ")} · ${dzd(p.amount)}`).join(" — ")}
          </p>
        )}
      </section>
    </DashboardShell>
  );
}
