"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Check } from "lucide-react";

import { createCard } from "@/app/(app)/wallet/actions";

export function CardCreator() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [amount, setAmount] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function create() {
    setMsg(null);
    startTransition(async () => {
      const res = await createCard(code, Number(amount) || 0);
      if (res.ok) {
        setMsg({ ok: true, text: `Card created for ${Number(amount).toLocaleString()} DZD.` });
        setCode("");
        setAmount("");
        router.refresh();
      } else {
        setMsg({ ok: false, text: res.error });
      }
    });
  }

  const inputClass =
    "mt-1 w-full rounded-lg border border-qcm-line bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:border-qcm-blue dark:border-white/15";

  return (
    <div className="rounded-xl border border-qcm-line bg-card p-6 dark:border-white/10">
      <h2 className="text-lg font-semibold text-foreground">Create a top-up card</h2>
      <p className="mt-1 text-sm text-qcm-muted dark:text-foreground/60">
        Type the code that will be printed on the physical card and set its value.
        The code is stored securely (hashed) — keep your own copy, it can&apos;t be shown again.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <label className="text-sm font-medium text-foreground">Card code</label>
          <input value={code} onChange={(e) => setCode(e.target.value)} className={`${inputClass} uppercase`} placeholder="e.g. BIMA-2026-AX7K" />
        </div>
        <div>
          <label className="text-sm font-medium text-foreground">Amount (DZD)</label>
          <input value={amount} onChange={(e) => setAmount(e.target.value)} type="number" min={1} className={inputClass} placeholder="e.g. 2000" />
        </div>
      </div>
      {msg && (
        <p className={`mt-3 flex items-center gap-1.5 text-sm font-medium ${msg.ok ? "text-qcm-teal" : "text-destructive"}`}>
          {msg.ok && <Check className="size-4" />} {msg.text}
        </p>
      )}
      <button onClick={create} disabled={pending || !code.trim() || !amount} className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60">
        <Plus className="size-4" /> {pending ? "Creating…" : "Create card"}
      </button>
    </div>
  );
}
