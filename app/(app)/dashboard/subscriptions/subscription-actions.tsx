"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, ShieldCheck } from "lucide-react";

import { verifySubscription, adminActivateSubscription } from "@/app/(app)/dashboard/subscribe/actions";

import { T, useT } from "@/components/i18n/lang-provider";
export function SubscriptionActions({ subId, role }: { subId: string; role: string }) {
  const tUi = useT();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const isAdmin = role === "super_admin" || role === "admin";

  function retry() {
    startTransition(async () => {
      const res = await verifySubscription(subId);
      if (res.ok) router.push("/dashboard/subscribe/complete?sub=" + subId);
      else router.refresh();
    });
  }

  function forceActivate() {
    startTransition(async () => {
      await adminActivateSubscription(subId);
      router.refresh();
    });
  }

  return (
    <div className="flex items-center gap-1.5">
      <button
        onClick={retry}
        disabled={pending}
        title={tUi("Re-check payment status with SlickPay")}
        className="inline-flex items-center gap-1 rounded-lg border border-qcm-line px-2.5 py-1 text-xs font-medium text-foreground hover:bg-black/[0.03] disabled:opacity-60 dark:border-white/15"
      >
        <RefreshCw className="size-3" /> <T>Retry</T>
      </button>
      {isAdmin && (
        <button
          onClick={forceActivate}
          disabled={pending}
          title={tUi("Force-activate (admin only — use after confirming payment)")}
          className="inline-flex items-center gap-1 rounded-lg border border-qcm-teal/40 px-2.5 py-1 text-xs font-medium text-qcm-teal hover:bg-qcm-teal/5 disabled:opacity-60"
        >
          <ShieldCheck className="size-3" /> <T>Activate</T>
        </button>
      )}
    </div>
  );
}
