import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { getRecentCards } from "@/lib/cards-loader";
import { CardCreator } from "./card-creator";

export const metadata: Metadata = { title: "Top-up Cards — Bimaristan Admin" };

const STATUS_BADGE: Record<string, string> = {
  active: "bg-qcm-teal/15 text-qcm-teal",
  redeemed: "bg-black/5 text-qcm-muted dark:bg-white/10 dark:text-muted-foreground",
  inactive: "bg-amber-500/15 text-amber-600",
  expired: "bg-destructive/10 text-destructive",
  voided: "bg-destructive/10 text-destructive",
};

function fmt(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export default async function AdminCardsPage() {
  await requireRole(["super_admin"]);
  const cards = await getRecentCards();

  return (
    <DashboardShell title="Top-up Cards" subtitle="Create & track redemption cards">
      <CardCreator />

      <div className="mt-8 overflow-hidden rounded-xl border border-qcm-line bg-card dark:border-white/10">
        <div className="border-b border-qcm-line px-6 py-3 dark:border-white/10">
          <h2 className="text-sm font-semibold text-foreground">Recent cards ({cards.length})</h2>
        </div>
        {cards.length === 0 ? (
          <p className="p-6 text-sm text-qcm-muted dark:text-foreground/60">No cards yet.</p>
        ) : (
          <ul className="divide-y divide-qcm-line dark:divide-white/10">
            {cards.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-4 px-6 py-3">
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    •••• {c.last4} — {c.faceValue.toLocaleString()} DZD
                  </p>
                  <p className="text-xs text-qcm-muted dark:text-foreground/60">
                    Created {fmt(c.createdAt)}
                    {c.redeemedAt ? ` · Redeemed ${fmt(c.redeemedAt)}` : ""}
                  </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${STATUS_BADGE[c.status] ?? STATUS_BADGE.inactive}`}>
                  {c.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </DashboardShell>
  );
}
