"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CreditCard } from "lucide-react";

import { saveStaffPaymentAccount } from "@/app/(app)/dashboard/payments/actions";

export type StaffAccountData = { holderName: string; baridimobRip: string; ccpNumber: string; ccpKey: string } | null;

const field = "mt-1 h-10 w-full rounded-lg border border-qcm-line bg-card px-3 text-sm text-foreground outline-none focus:border-qcm-blue dark:border-white/15";

/** The super admin sets or fixes the BaridiMob / CCP account of a team member. */
export function StaffAccountEditor({ userId, account }: { userId: string; account: StaffAccountData }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const has = !!account;

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        data-testid="staff-account-toggle"
        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${has ? "text-qcm-teal" : "text-amber-700 dark:text-amber-300"}`}
      >
        <CreditCard className="size-3.5" aria-hidden /> {has ? "Payment account set" : "No payment account yet"} · {open ? "close" : "edit"}
      </button>
      {open && (
        <form
          className="mt-2 grid gap-2 rounded-lg border border-qcm-line p-3 dark:border-white/15"
          data-testid="staff-account-form"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            setMsg(null);
            startTransition(async () => {
              const res = await saveStaffPaymentAccount(userId, fd);
              setMsg(res.ok ? { ok: true, text: "Saved." } : { ok: false, text: res.error });
              if (res.ok) router.refresh();
            });
          }}
        >
          <label className="text-xs font-medium text-foreground">Account holder
            <input name="holder_name" defaultValue={account?.holderName ?? ""} className={field} />
          </label>
          <label className="text-xs font-medium text-foreground">BaridiMob RIP (20 digits)
            <input name="baridimob_rip" inputMode="numeric" defaultValue={account?.baridimobRip ?? ""} className={`${field} font-mono`} />
          </label>
          <div className="grid grid-cols-[minmax(0,1fr)_80px] gap-2">
            <label className="text-xs font-medium text-foreground">CCP number
              <input name="ccp_number" inputMode="numeric" defaultValue={account?.ccpNumber ?? ""} className={`${field} font-mono`} />
            </label>
            <label className="text-xs font-medium text-foreground">Key
              <input name="ccp_key" inputMode="numeric" maxLength={2} defaultValue={account?.ccpKey ?? ""} className={`${field} font-mono`} />
            </label>
          </div>
          <button type="submit" disabled={pending} data-testid="staff-account-save" className="h-10 rounded-lg bg-qcm-blue text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60">
            {pending ? "Saving…" : "Save account"}
          </button>
          {msg && (
            <p role="status" data-testid="staff-account-msg" className={`text-xs font-medium ${msg.ok ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}`}>{msg.text}</p>
          )}
        </form>
      )}
    </div>
  );
}
