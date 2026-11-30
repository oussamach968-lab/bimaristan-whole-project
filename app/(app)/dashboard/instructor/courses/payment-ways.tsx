"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { setCoursePaymentMethods } from "@/app/(app)/dashboard/payments/actions";

export const WAY_LABELS: { key: "slickpay" | "manual" | "wallet"; label: string; hint: string }[] = [
  { key: "slickpay", label: "Card payment (SlickPay)", hint: "The student pays online with his card." },
  { key: "manual", label: "BaridiMob / CCP", hint: "The student sends the money to your account and uploads a proof. You confirm it." },
  { key: "wallet", label: "Wallet", hint: "The student pays from his Bimaristan wallet balance." },
];

/** Checkboxes used inside the create-course form (the form sends them as "ways"). */
export function PaymentWaysFields({ defaults = ["slickpay", "manual", "wallet"], hasAccount, what = "course" }: { defaults?: string[]; hasAccount: boolean; what?: string }) {
  return (
    <fieldset className="mt-4" data-testid="ways-fields">
      <legend className="block text-sm font-medium text-foreground">How can students pay for this {what}?</legend>
      <input type="hidden" name="ways_sent" value="1" />
      <div className="mt-2 flex flex-col gap-2">
        {WAY_LABELS.map((w) => (
          <label key={w.key} className="flex items-start gap-3 rounded-lg border border-qcm-line p-3 text-sm dark:border-white/15">
            <input type="checkbox" name="ways" value={w.key} defaultChecked={defaults.includes(w.key) && (w.key !== "manual" || hasAccount)} className="mt-1 size-4" data-testid={`way-${w.key}`} />
            <span>
              <span className="font-semibold text-foreground">{w.label}</span>
              <span className="block text-xs text-qcm-muted dark:text-muted-foreground">{w.hint}</span>
            </span>
          </label>
        ))}
      </div>
      {!hasAccount && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">To accept BaridiMob / CCP, first add your account on the Payment account page.</p>}
    </fieldset>
  );
}

/** Lets the instructor change the ways of paying of an existing course. */
export function PaymentWaysEditor({ courseId, current, hasAccount }: { courseId: string; current: string[]; hasAccount: boolean }) {
  const router = useRouter();
  const [ways, setWays] = useState<string[]>(current);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const toggle = (k: string) => {
    setMsg(null);
    setWays((w) => (w.includes(k) ? w.filter((x) => x !== k) : [...w, k]));
  };
  const save = () =>
    startTransition(async () => {
      const res = await setCoursePaymentMethods(courseId, ways);
      setMsg(res.ok ? { ok: true, text: "Saved." } : { ok: false, text: res.error });
      if (res.ok) router.refresh();
    });

  return (
    <section className="mb-6 rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10" data-testid="ways-editor">
      <h2 className="text-base font-semibold text-foreground">How students can pay</h2>
      <div className="mt-3 flex flex-col gap-2">
        {WAY_LABELS.map((w) => (
          <label key={w.key} className="flex items-start gap-3 rounded-lg border border-qcm-line p-3 text-sm dark:border-white/15">
            <input type="checkbox" checked={ways.includes(w.key)} onChange={() => toggle(w.key)} className="mt-1 size-4" data-testid={`way-${w.key}`} />
            <span>
              <span className="font-semibold text-foreground">{w.label}</span>
              <span className="block text-xs text-qcm-muted dark:text-muted-foreground">{w.hint}</span>
            </span>
          </label>
        ))}
      </div>
      {!hasAccount && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">To accept BaridiMob / CCP, first add the account on the Payment account page.</p>}
      {msg && (
        <p role="status" data-testid="ways-msg" className={`mt-3 rounded-lg px-3 py-2 text-sm font-medium ${msg.ok ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300" : "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300"}`}>{msg.text}</p>
      )}
      <button type="button" onClick={save} disabled={pending} data-testid="ways-save" className="mt-3 rounded-lg bg-qcm-blue px-5 py-2 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60">
        {pending ? "Saving…" : "Save payment options"}
      </button>
    </section>
  );
}
