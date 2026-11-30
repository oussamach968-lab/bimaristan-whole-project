"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Wallet, Loader2 } from "lucide-react";

import { buyPack, buyPackWithWallet } from "@/app/(app)/dashboard/explore/pack-actions";
import { previewPromo } from "@/app/(app)/dashboard/promo-actions";
import { PromoCodeField, type AppliedPromo } from "@/components/dashboard/promo/promo-code-field";

import { T } from "@/components/i18n/lang-provider";
export function PackBuy({ packId, isFree }: { packId: string; isFree: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [promo, setPromo] = useState<AppliedPromo | null>(null);
  const freeWithCode = !!promo && promo.final <= 0;

  function payWallet() {
    setError(null);
    startTransition(async () => {
      const res = await buyPackWithWallet(packId, promo?.code ?? null);
      if (!res.ok) setError(res.error);
      else router.push("/dashboard/courses");
    });
  }
  function payCard() {
    setError(null);
    startTransition(async () => {
      const res = await buyPack(packId, promo?.code ?? null);
      if (!res.ok) setError(res.error);
      else if ("redirectUrl" in res) window.location.href = res.redirectUrl;
      else router.push("/dashboard/courses");
    });
  }

  return (
    <div>
      {!isFree && (
        <div className="mb-3">
          <PromoCodeField onChange={setPromo} check={(c) => previewPromo(c, { kind: "pack", refId: packId })} />
        </div>
      )}
      <button
        onClick={payWallet}
        disabled={pending}
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-qcm-blue py-3 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60"
      >
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Wallet className="size-4" />}
        {isFree || freeWithCode ? <T>{"Get this pack"}</T> : <T>{"Pay with wallet"}</T>}
      </button>
      {!isFree && !freeWithCode && (
        <button
          onClick={payCard}
          disabled={pending}
          className="mt-2 inline-flex w-full items-center justify-center rounded-lg border border-qcm-line py-3 text-sm font-semibold text-foreground hover:bg-black/[0.03] disabled:opacity-60 dark:border-white/15 dark:hover:bg-white/5"
        >
          <T>Pay with card (SATIM)</T>
        </button>
      )}
      {error && <p className="mt-3 text-sm font-medium text-destructive"><T>{error}</T></p>}
    </div>
  );
}
