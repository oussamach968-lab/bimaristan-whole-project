"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Gift, Lock } from "lucide-react";

import { T, useT } from "@/components/i18n/lang-provider";
import { redeemPoints } from "./actions";

export function RedeemTiers({ balance, tiers, blocked }: { balance: number; tiers: { points: number; percent: number }[]; blocked: boolean }) {
  const tUi = useT();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="points-tiers">
        {tiers.map((t) => {
          const can = balance >= t.points && !blocked;
          return (
            <div key={t.points} className={`rounded-xl border p-4 ${can ? "border-qcm-teal bg-qcm-teal/5" : "border-qcm-line dark:border-white/10"}`} data-testid="points-tier">
              <p className="text-2xl font-black text-foreground">−{t.percent}%</p>
              <p className="text-sm text-qcm-muted dark:text-foreground/70"><T>on the MCQ subscription</T></p>
              <p className="mt-2 text-sm font-semibold text-foreground">{t.points.toLocaleString("en-US")} <T>points</T></p>
              <button
                type="button"
                disabled={!can || pending}
                onClick={() => {
                  if (!window.confirm(tUi("Use {0} points for {1}% off your next MCQ subscription?").replace("{0}", t.points.toLocaleString("en-US")).replace("{1}", String(t.percent)))) return;
                  setError(null);
                  start(async () => {
                    const r = await redeemPoints(t.points);
                    if (!r.ok) return setError(r.error);
                    router.refresh();
                  });
                }}
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-qcm-teal px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-black/10 disabled:text-qcm-muted dark:disabled:bg-white/10"
                data-testid={`points-redeem-${t.points}`}
              >
                {can ? <Gift className="size-4" aria-hidden /> : <Lock className="size-4" aria-hidden />}
                {can ? <T>Get this discount</T> : balance >= t.points ? <T>Use your code first</T> : <>{(t.points - balance).toLocaleString("en-US")} <T>more points</T></>}
              </button>
            </div>
          );
        })}
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-red-700" data-testid="points-error"><T>{error}</T></p>}
    </div>
  );
}
