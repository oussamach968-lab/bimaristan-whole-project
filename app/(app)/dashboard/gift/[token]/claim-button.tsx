"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { CheckCircle2, Gift } from "lucide-react";

import { claimGift } from "../actions";
import { T, useT } from "@/components/i18n/lang-provider";

export function ClaimButton({ token }: { token: string }) {
  const t = useT();
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (done)
    return (
      <div className="mt-5" role="status" data-testid="gift-done">
        <p className="flex items-center justify-center gap-2 font-semibold text-qcm-teal"><CheckCircle2 className="size-5" aria-hidden /><T>Your subscription is active!</T></p>
        <Link href="/dashboard/qcm" className="mt-3 inline-flex rounded-xl bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white"><T>Start practising</T></Link>
      </div>
    );
  return (
    <div className="mt-5">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await claimGift(token);
            if (r.ok) setDone(true);
            else setError(t(r.error));
          })
        }
        className="inline-flex items-center gap-2 rounded-xl bg-qcm-blue px-6 py-3 text-sm font-bold text-white disabled:opacity-60"
        data-testid="gift-claim"
      >
        <Gift className="size-4" aria-hidden /> {pending ? t("Activating…") : t("Get my free subscription")}
      </button>
      {error && <p role="alert" className="mt-3 text-sm text-destructive" data-testid="gift-error">{error}</p>}
    </div>
  );
}
