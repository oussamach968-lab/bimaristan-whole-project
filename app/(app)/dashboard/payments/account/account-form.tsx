"use client";

import { useState, useTransition } from "react";

import { saveMyPaymentAccount, type SimpleResult } from "../actions";

export type AccountDefaults = { holderName: string; baridimobRip: string; ccpNumber: string; ccpKey: string };

const input =
  "mt-2 h-12 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground outline-none focus:border-qcm-blue dark:border-white/15";

export function AccountForm({ defaults }: { defaults: AccountDefaults }) {
  const [state, setState] = useState<SimpleResult | undefined>(undefined);
  const [pending, startTransition] = useTransition();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setState(undefined);
        startTransition(async () => setState(await saveMyPaymentAccount(undefined, fd)));
      }}
      className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10" data-testid="account-form">
      <label htmlFor="holder_name" className="block text-sm font-medium text-foreground">Account holder name</label>
      <input id="holder_name" name="holder_name" defaultValue={defaults.holderName} required className={input} placeholder="Name as on the account" />

      <label htmlFor="baridimob_rip" className="mt-4 block text-sm font-medium text-foreground">BaridiMob RIP (20 digits)</label>
      <input id="baridimob_rip" name="baridimob_rip" inputMode="numeric" defaultValue={defaults.baridimobRip} className={`${input} font-mono`} placeholder="00799999XXXXXXXXXXXX" />
      <p className="mt-1 text-xs text-qcm-muted dark:text-muted-foreground">Find it in the BaridiMob app, under &ldquo;Mon RIP&rdquo;.</p>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_96px] gap-3">
        <div>
          <label htmlFor="ccp_number" className="block text-sm font-medium text-foreground">CCP number</label>
          <input id="ccp_number" name="ccp_number" inputMode="numeric" defaultValue={defaults.ccpNumber} className={`${input} font-mono`} placeholder="0012345678" />
        </div>
        <div>
          <label htmlFor="ccp_key" className="block text-sm font-medium text-foreground">Key</label>
          <input id="ccp_key" name="ccp_key" inputMode="numeric" maxLength={2} defaultValue={defaults.ccpKey} className={`${input} font-mono`} placeholder="12" />
        </div>
      </div>
      <p className="mt-1 text-xs text-qcm-muted dark:text-muted-foreground">Fill the RIP, the CCP, or both. Students can only pay with what you fill in.</p>

      <button type="submit" disabled={pending} data-testid="account-save" className="mt-5 inline-flex h-12 w-full items-center justify-center rounded-xl bg-qcm-blue text-base font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60">
        {pending ? "Saving…" : "Save account"}
      </button>
      {state?.ok === true && <p role="status" data-testid="account-ok" className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">Saved.</p>}
      {state?.ok === false && <p role="alert" data-testid="account-error" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700 dark:bg-red-500/10 dark:text-red-300">{state.error}</p>}
    </form>
  );
}
