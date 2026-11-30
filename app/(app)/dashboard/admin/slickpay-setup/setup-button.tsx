"use client";

import { useState, useTransition } from "react";

import { listAccounts } from "./actions";
import type { SlickAccount } from "@/lib/slickpay";

export function SetupButton() {
  const [accounts, setAccounts] = useState<SlickAccount[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function load() {
    setError(null);
    setAccounts(null);
    startTransition(async () => {
      const res = await listAccounts();
      if (res.ok) setAccounts(res.accounts);
      else setError(res.error);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-qcm-muted dark:text-foreground/70">
        Click below to fetch your SlickPay bank accounts. Copy the UUID of the account
        that should receive payments into <code className="rounded bg-black/5 px-1 dark:bg-white/10">SLICKPAY_ACCOUNT_UUID</code>.
      </p>

      <button
        type="button"
        onClick={load}
        disabled={pending}
        className="self-start rounded-lg bg-qcm-blue px-6 py-3 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60"
      >
        {pending ? "Loading…" : "Show my SlickPay accounts"}
      </button>

      {accounts && accounts.length === 0 && (
        <p className="rounded-lg bg-amber-500/10 px-4 py-3 text-sm font-medium text-amber-700">
          No accounts found. Add a bank account in your SlickPay dashboard first.
        </p>
      )}

      {accounts && accounts.length > 0 && (
        <ul className="space-y-2">
          {accounts.map((a) => (
            <li key={a.uuid} className="rounded-lg border border-qcm-line bg-card p-4 dark:border-white/10">
              <p className="text-sm font-semibold text-foreground">
                {a.title} {a.isDefault && <span className="ml-2 rounded-full bg-qcm-teal/15 px-2 py-0.5 text-xs text-qcm-teal">default</span>}
              </p>
              <p className="mt-1 text-xs text-qcm-muted dark:text-muted-foreground">RIB: {a.rib}</p>
              <p className="mt-2 text-xs text-foreground">SLICKPAY_ACCOUNT_UUID =</p>
              <p className="mt-1 select-all break-all rounded-lg border border-qcm-line bg-black/[0.02] p-2 font-mono text-xs text-foreground dark:border-white/15 dark:bg-white/5">
                {a.uuid}
              </p>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p className="rounded-lg bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
