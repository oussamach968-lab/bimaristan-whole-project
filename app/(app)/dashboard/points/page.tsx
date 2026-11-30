import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { T } from "@/components/i18n/lang-provider";
import { CopyBox } from "@/components/ambassador/copy-box";
import { requireUser } from "@/lib/supabase/auth";
import { DAILY_CAP, POINT_TIERS, pointsCodes, pointsSummary } from "@/lib/study-points";
import { RedeemTiers } from "./redeem";

export const metadata: Metadata = { title: "Study points — Bimaristan" };
export const dynamic = "force-dynamic";

const n = (x: number) => Math.floor(x).toLocaleString("en-US");

export default async function PointsPage() {
  const me = await requireUser();
  const [sum, codes] = await Promise.all([pointsSummary(), pointsCodes(me.id)]);
  const s = sum ?? { earned: 0, today: 0, spent: 0, balance: 0, cap: DAILY_CAP };
  const waiting = codes.find((c) => !c.used && !c.expired);
  const next = POINT_TIERS.find((t) => t.points > s.balance);
  return (
    <DashboardShell title="Study points" subtitle="Study, earn points, get a discount">
      <div className="mx-auto grid max-w-4xl gap-5">
        <section className="flex flex-wrap items-center gap-6 rounded-2xl border border-qcm-line bg-card p-6 dark:border-white/10">
          <span className="flex size-16 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-600"><Sparkles className="size-8" aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <p className="text-4xl font-black tabular-nums text-foreground" data-testid="points-balance">{n(s.balance)}</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/70"><T>points available</T>{next ? <> · {n(next.points - s.balance)} <T>more for</T> −{next.percent}%</> : null}</p>
          </div>
          <div className="w-full sm:w-64">
            <p className="text-sm font-semibold text-foreground"><T>Today</T>: <span data-testid="points-today">{n(s.today)}</span> / {s.cap}</p>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
              <div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.min(100, (s.today / s.cap) * 100)}%` }} />
            </div>
          </div>
        </section>

        {waiting && (
          <section className="rounded-2xl border-2 border-qcm-teal bg-qcm-teal/5 p-6" data-testid="points-code">
            <p className="font-semibold text-foreground"><T>Your discount code</T>: −{waiting.percent}%</p>
            <p className="mt-1 text-sm text-qcm-muted dark:text-foreground/70">
              <T>Use it on your next MCQ subscription. It works only on your account.</T>
              {waiting.expiresAt && <> <T>Valid until</T> {new Date(waiting.expiresAt).toLocaleDateString("fr-DZ")}. <T>If you don't use it, your points come back.</T></>}
            </p>
            <div className="mt-3"><CopyBox value={waiting.code} big /></div>
            <Link href={`/dashboard/subscribe?promo=${waiting.code}`} className="mt-4 inline-block rounded-lg bg-qcm-teal px-5 py-2.5 text-sm font-semibold text-white" data-testid="points-use">
              <T>Use it now</T> →
            </Link>
          </section>
        )}

        <section className="rounded-2xl border border-qcm-line bg-card p-6 dark:border-white/10">
          <h2 className="font-semibold text-foreground"><T>Turn your points into a discount</T></h2>
          <p className="mb-4 mt-1 text-sm text-qcm-muted dark:text-foreground/70"><T>Points only give discounts: they can't be turned into money or wallet balance.</T></p>
          <RedeemTiers balance={s.balance} tiers={[...POINT_TIERS]} blocked={!!waiting} />
        </section>

        <section className="rounded-2xl border border-qcm-line bg-card p-6 text-sm dark:border-white/10">
          <h2 className="font-semibold text-foreground"><T>How to earn points</T></h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-qcm-muted dark:text-foreground/70">
            <li><T>A fully right MCQ answer gives 1 point, a partly right one 0.5.</T></li>
            <li><T>Each question counts once a day, and you can earn up to 200 points a day.</T></li>
            <li><T>Points never expire.</T></li>
          </ul>
        </section>

        {codes.length > 0 && (
          <section className="rounded-2xl border border-qcm-line bg-card p-6 text-sm dark:border-white/10">
            <h2 className="font-semibold text-foreground"><T>Your codes</T></h2>
            <ul className="mt-2 divide-y divide-qcm-line dark:divide-white/10">
              {codes.map((c) => (
                <li key={c.code} className="flex flex-wrap items-center justify-between gap-2 py-2" data-testid="points-history">
                  <span className="font-mono font-semibold">{c.code}</span>
                  <span>−{c.percent}% · {n(c.points)} <T>points</T></span>
                  <span className="text-qcm-muted">{c.used ? <T>Used</T> : c.expired ? <T>Expired, points given back</T> : <T>Waiting</T>}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </DashboardShell>
  );
}
