"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CreditCard, Info, CheckCircle2 } from "lucide-react";

import { redeemCard } from "@/app/(app)/wallet/actions";

import { T, useT } from "@/components/i18n/lang-provider";
/** "Redeem Card" panel, wired to the real redeem flow. */
export function RedeemCard() {
  const tUi = useT();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    setMsg(null);
    startTransition(async () => {
      const res = await redeemCard(code);
      if (res.ok) {
        setMsg({ ok: true, text: `Added ${res.amount.toLocaleString()} DZD. New balance: ${res.balance.toLocaleString()} DZD.` });
        setCode("");
        router.refresh();
      } else {
        setMsg({ ok: false, text: res.error });
      }
    });
  }

  return (
    <section
      aria-label={tUi("Redeem card")}
      className="hairline flex flex-col rounded-card border bg-card p-6 shadow-card"
    >
      <h2 className="text-xl font-semibold text-ink dark:text-foreground"><T>Redeem Card</T></h2>
      <p className="mt-2 text-lg text-ink dark:text-foreground">
        <T>Enter the code from your Bimaristan card.</T>
      </p>

      <div className="mt-6 flex flex-col">
        <label htmlFor="card-code" className="text-[15px] text-ink dark:text-foreground">
          <T>Card Code</T>
        </label>
        <div className="relative mt-2">
          <input
            id="card-code"
            name="card-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
            placeholder="XXXX-XXXX-XXXX-XXXX"
            className="hairline h-[50px] w-full rounded-[5px] border bg-chip pl-4 pr-12 text-[15px] uppercase text-ink placeholder:text-black/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-tint dark:text-foreground dark:placeholder:text-foreground/50"
          />
          <CreditCard
            className="pointer-events-none absolute right-4 top-1/2 size-6 -translate-y-1/2 text-ink/70 dark:text-foreground/70"
            strokeWidth={1.75}
            aria-hidden
          />
        </div>

        <button
          type="button"
          onClick={submit}
          disabled={pending || !code.trim()}
          className="mt-4 inline-flex h-[50px] items-center justify-center rounded-[5px] bg-primary text-[15px] font-semibold text-white transition-colors hover:bg-primary/90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {pending ? <T>{"Verifying…"}</T> : <T>{"Verify & Redeem"}</T>}
        </button>

        {msg && (
          <div
            className={`mt-4 flex items-start gap-2 rounded-[5px] p-3 ${
              msg.ok ? "bg-qcm-teal/10 text-qcm-teal" : "bg-destructive/10 text-destructive"
            }`}
          >
            {msg.ok && <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden />}
            <p className="text-[15px] font-medium"><T>{msg.text}</T></p>
          </div>
        )}

        <div className="mt-4 flex items-start gap-2 rounded-[5px] bg-chip p-3 dark:bg-tint">
          <Info className="mt-0.5 size-6 shrink-0 text-ink dark:text-foreground" strokeWidth={1.75} aria-hidden />
          <p className="text-[15px] text-ink dark:text-foreground">
            <T>Redemption is instant and non-reversible. Make sure the code is correct.</T>
          </p>
        </div>
      </div>
    </section>
  );
}
