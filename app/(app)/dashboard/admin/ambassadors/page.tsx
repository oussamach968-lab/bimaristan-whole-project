import type { Metadata } from "next";
import Link from "next/link";
import { Heart } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { adminDb } from "@/lib/manual-payments";
import { AddAmbassador } from "./add-form";

export const metadata: Metadata = { title: "Ambassadors — Bimaristan" };
export const dynamic = "force-dynamic";

const dzd = (n: number) => `${Math.round(n).toLocaleString("fr-DZ").replace(/ | /g, " ")} DA`;

export default async function AmbassadorsPage() {
  await requireRole(["super_admin", "admin"]);
  const db = adminDb();
  const [{ data: a }, { data: r }] = await Promise.all([
    db.from("ambassadors").select("user_id, code, link_pct, code_pct, active, created_at").order("created_at", { ascending: false }),
    db.from("ambassador_referrals").select("ambassador_id, student_id, commission, payout_id"),
  ]);
  const ambs = (a ?? []) as { user_id: string; code: string; link_pct: number; code_pct: number; active: boolean }[];
  const refs = (r ?? []) as { ambassador_id: string; student_id: string; commission: number; payout_id: string | null }[];
  const ids = ambs.map((x) => x.user_id);
  const { data: us } = ids.length ? await db.from("users").select("id, full_name, email").in("id", ids) : { data: [] };
  const name = new Map(((us ?? []) as { id: string; full_name: string | null; email: string | null }[]).map((u) => [u.id, u.full_name || u.email || "—"]));
  const totalOwed = refs.filter((x) => !x.payout_id).reduce((s, x) => s + x.commission, 0);
  return (
    <DashboardShell title="Ambassadors" subtitle="Links, codes and prepaid subscriptions">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/dashboard/admin" className="text-sm font-medium text-qcm-blue">← Admin</Link>
        <p className="text-sm text-foreground">To pay in total: <strong data-testid="amb-total-owed">{dzd(totalOwed)}</strong></p>
      </div>
      <p className="mb-4 max-w-3xl text-sm text-qcm-muted">
        Ambassadors earn a share of each MCQ subscription bought through their link (8% by default) or their code (6%). The student&apos;s price never changes.
        You pay them outside the site and record it here. You can also give them prepaid links holding free subscriptions.
      </p>
      <AddAmbassador />
      {ambs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-qcm-line p-10 text-center dark:border-white/15">
          <Heart className="mx-auto size-10 text-qcm-muted" aria-hidden />
          <p className="mt-3 font-medium text-foreground">No ambassadors yet</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-qcm-line dark:border-white/10">
          <table className="w-full text-sm">
            <thead className="bg-black/5 text-left text-xs uppercase text-qcm-muted dark:bg-white/5">
              <tr><th className="px-3 py-2">Ambassador</th><th className="px-3 py-2">Code</th><th className="px-3 py-2 text-right">Link / code</th><th className="px-3 py-2 text-right">Students</th><th className="px-3 py-2 text-right">Earned</th><th className="px-3 py-2 text-right">To pay</th></tr>
            </thead>
            <tbody>
              {ambs.map((x) => {
                const mine = refs.filter((y) => y.ambassador_id === x.user_id);
                return (
                  <tr key={x.user_id} className="border-t border-qcm-line dark:border-white/10" data-testid="amb-row">
                    <td className="px-3 py-2">
                      <Link href={`/dashboard/admin/ambassadors/${x.user_id}`} className="font-semibold text-qcm-blue">{name.get(x.user_id)}</Link>
                      {!x.active && <span className="ml-2 rounded bg-black/5 px-1.5 py-0.5 text-xs text-qcm-muted">paused</span>}
                    </td>
                    <td className="px-3 py-2 font-mono font-bold">{x.code}</td>
                    <td className="px-3 py-2 text-right">{Number(x.link_pct)}% / {Number(x.code_pct)}%</td>
                    <td className="px-3 py-2 text-right tabular-nums">{new Set(mine.map((y) => y.student_id)).size}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{dzd(mine.reduce((s, y) => s + y.commission, 0))}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{dzd(mine.filter((y) => !y.payout_id).reduce((s, y) => s + y.commission, 0))}</td>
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
