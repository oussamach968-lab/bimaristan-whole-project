"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CreditCard, Send, Wallet } from "lucide-react";

import { T, useT } from "@/components/i18n/lang-provider";
import { cn } from "@/lib/utils";
import { payBookPackWithCard, payBookPackWithWallet } from "../actions";
import { startManualBookPackPayment } from "@/app/(app)/dashboard/payments/actions";

type Plan = "exam" | "yearly" | "lifetime";
const PLAN_NAME: Record<Plan, string> = { exam: "Exam Access", yearly: "Yearly", lifetime: "Lifetime" };
const PLAN_SUB: Record<Plan, string> = { exam: "Until your exam", yearly: "1 year", lifetime: "Forever" };
const dz = (n: number) => `${Math.round(n).toLocaleString("en-US")} DZD`;

export function BuyPack({
  packId,
  plans,
  manual = [],
  openPaymentId = null,
}: {
  packId: string;
  plans: { plan: Plan; price: number; separate: number }[];
  /** BaridiMob / CCP: only when every book of the pack is by the same author. */
  manual?: ("baridimob" | "ccp")[];
  /** A BaridiMob / CCP payment the student already started for this pack. */
  openPaymentId?: string | null;
}) {
  const tUi = useT();
  const router = useRouter();
  const [plan, setPlan] = useState<Plan>(plans[plans.length - 1]?.plan ?? "lifetime");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const chosen = plans.find((p) => p.plan === plan) ?? plans[0];
  const save = chosen ? chosen.separate - chosen.price : 0;

  function go(fn: () => ReturnType<typeof payBookPackWithWallet>) {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) return setError(r.error);
      if ("paymentUrl" in r) {
        window.location.href = r.paymentUrl;
        return;
      }
      router.push("/dashboard/books");
      router.refresh();
    });
  }

  if (!chosen) return null;
  return (
    <div data-testid="pack-buy">
      <p className="font-serif text-lg font-bold"><T>Choose your access</T></p>
      <div className="mt-3 flex flex-col gap-2" role="radiogroup" aria-label={tUi("Plans")}>
        {plans.map((p) => (
          <button
            key={p.plan}
            type="button"
            role="radio"
            aria-checked={plan === p.plan}
            onClick={() => {
              setPlan(p.plan);
              setError(null);
            }}
            data-testid={`pack-plan-${p.plan}`}
            className={cn(
              "flex items-center justify-between gap-3 rounded-xl border-2 px-4 py-3 text-left transition-colors",
              plan === p.plan ? "border-[#7a3b1d] bg-[#7a3b1d]/5" : "border-[#e2d5bd] hover:border-[#c9b89a] dark:border-white/15"
            )}
          >
            <span>
              <span className="block text-sm font-semibold"><T>{PLAN_NAME[p.plan]}</T></span>
              <span className="block text-xs opacity-70"><T>{PLAN_SUB[p.plan]}</T></span>
            </span>
            <span className="text-right">
              <span className="block font-serif text-lg font-bold">{p.price > 0 ? dz(p.price) : <T>Free</T>}</span>
              {p.separate > p.price && <span className="block text-[11px] line-through opacity-60">{dz(p.separate)}</span>}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-4 flex items-baseline justify-between border-t border-dashed border-[#e2d5bd] pt-4 dark:border-white/10">
        <span className="text-sm opacity-80"><T>Total</T></span>
        <span className="font-serif text-2xl font-bold" data-testid="pack-price">{chosen.price > 0 ? dz(chosen.price) : <T>Free</T>}</span>
      </div>
      {save > 0 && (
        <p className="mt-1 text-right text-sm font-semibold text-emerald-700 dark:text-emerald-400" data-testid="pack-save">
          <T>You save</T> {dz(save)}
        </p>
      )}

      <div className="mt-4 flex flex-col gap-2">
        {chosen.price <= 0 ? (
          <button type="button" disabled={pending} onClick={() => go(() => payBookPackWithWallet(packId, plan))} className="w-full rounded-xl bg-[#7a3b1d] px-4 py-3 text-sm font-semibold text-[#f6e7c8] disabled:opacity-60" data-testid="pack-get-free">
            <T>Get it free</T>
          </button>
        ) : (
          <>
            <button type="button" disabled={pending} onClick={() => go(() => payBookPackWithWallet(packId, plan))} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#7a3b1d] px-4 py-3 text-sm font-semibold text-[#f6e7c8] hover:bg-[#62301a] disabled:opacity-60" data-testid="pack-pay-wallet">
              <Wallet className="size-4" aria-hidden /> <T>Pay with wallet</T>
            </button>
            <button type="button" disabled={pending} onClick={() => go(() => payBookPackWithCard(packId, plan))} className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#7a3b1d] px-4 py-3 text-sm font-semibold text-[#7a3b1d] hover:bg-[#7a3b1d]/5 disabled:opacity-60 dark:border-[#e7c9a0] dark:text-[#e7c9a0]" data-testid="pack-pay-card">
              <CreditCard className="size-4" aria-hidden /> <T>Pay by card (CIB / Edahabia)</T>
            </button>
            {openPaymentId ? (
              <button type="button" onClick={() => router.push(`/dashboard/payments/${openPaymentId}`)} className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-amber-500 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 dark:bg-amber-500/10 dark:text-amber-200" data-testid="pack-open-payment">
                <Send className="size-4" aria-hidden /> <T>Continue my BaridiMob / CCP payment</T>
              </button>
            ) : (
              manual.map((m) => (
                <button
                  key={m}
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    setError(null);
                    start(async () => {
                      const r = await startManualBookPackPayment(packId, plan, m);
                      if (!r.ok) return setError(r.error);
                      router.push(`/dashboard/payments/${r.paymentId}`);
                    });
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-qcm-line bg-white/60 px-4 py-3 text-sm font-semibold text-foreground hover:bg-white disabled:opacity-60 dark:border-white/15 dark:bg-white/5"
                  data-testid={`pack-pay-${m}`}
                >
                  <Send className="size-4" aria-hidden /> {m === "baridimob" ? <T>Pay with BaridiMob</T> : <T>Pay with CCP</T>}
                </button>
              ))
            )}
          </>
        )}
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-red-700" data-testid="pack-error"><T>{error}</T></p>}
    </div>
  );
}
