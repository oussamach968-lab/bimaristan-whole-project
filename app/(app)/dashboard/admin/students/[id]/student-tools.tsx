"use client";

import { useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import type { PlanOption } from "@/lib/admin-students";
import { dzd } from "@/lib/admin-money-format";
import { adjustWallet, grantSubscription, refundSubscription, updateSubscription, type AdminResult } from "../actions";

const input =
  "mt-1.5 h-11 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground disabled:opacity-60 dark:border-white/15";
const label = "block text-sm font-medium text-foreground";
const primaryBtn =
  "inline-flex h-10 items-center justify-center rounded-lg bg-qcm-blue px-4 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60";
const ghostBtn =
  "inline-flex h-10 items-center justify-center rounded-lg border border-qcm-line px-4 text-sm font-semibold text-foreground hover:bg-black/5 disabled:opacity-60 dark:border-white/15 dark:hover:bg-white/10";

/**
 * A two-step form: "Review" shows what is about to happen, "Confirm" sends it.
 * (No browser pop-ups, so it behaves the same everywhere.)
 */
function ConfirmForm({
  action,
  okText,
  summarize,
  reviewLabel,
  confirmLabel,
  hidden,
  onDone,
  testid,
  children,
}: {
  action: (fd: FormData) => Promise<AdminResult>;
  okText: string;
  summarize: (fd: FormData) => string;
  reviewLabel: string;
  confirmLabel: string;
  hidden: Record<string, string>;
  /** If given, the parent shows the success message (so it survives this form closing). */
  onDone?: (text: string) => void;
  testid: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const saved = useRef<FormData | null>(null);
  const [step, setStep] = useState<"edit" | "confirm">("edit");
  const [summary, setSummary] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, setPending] = useState(false);

  function review() {
    const f = ref.current;
    if (!f || !f.reportValidity()) return;
    saved.current = new FormData(f);
    setSummary(summarize(saved.current));
    setMsg(null);
    setStep("confirm");
  }

  async function send() {
    const fd = saved.current;
    if (!fd || pending) return;
    setPending(true);
    let r: AdminResult;
    try {
      r = await action(fd);
    } catch {
      r = { ok: false, error: "Something went wrong. Please try again." };
    }
    setPending(false);
    if (r.ok) {
      if (!onDone) setMsg({ ok: true, text: okText });
      ref.current?.reset();
      setStep("edit");
      onDone?.(okText);
      router.refresh();
    } else {
      setMsg({ ok: false, text: r.error });
      setStep("edit");
    }
  }

  return (
    <form
      ref={ref}
      data-testid={testid}
      onSubmit={(e) => {
        e.preventDefault();
        if (step === "edit") review();
        else send();
      }}
    >
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <fieldset disabled={step === "confirm" || pending} className="min-w-0 border-0 p-0">
        {children}
      </fieldset>

      {step === "confirm" && (
        <div className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-foreground" data-testid="confirm-box">
          <p className="font-semibold">Please check before confirming</p>
          <p className="mt-1">{summary}</p>
        </div>
      )}
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`mt-3 text-sm font-medium ${msg.ok ? "text-qcm-teal" : "text-destructive"}`} data-testid={msg.ok ? "action-ok" : "action-error"}>
          {msg.text}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {step === "edit" ? (
          <button type="submit" className={primaryBtn}>
            {reviewLabel}
          </button>
        ) : (
          <>
            <button type="submit" disabled={pending} className={primaryBtn} data-testid="confirm-btn">
              {pending ? "Saving…" : confirmLabel}
            </button>
            <button type="button" disabled={pending} className={ghostBtn} onClick={() => setStep("edit")}>
              Back
            </button>
          </>
        )}
      </div>
    </form>
  );
}

const planName = (plans: PlanOption[], id: string) => plans.find((p) => p.id === id)?.label ?? "the chosen plan";

/* ------------------------------------------------------------------ */
/* Subscription: edit + refund                                         */
/* ------------------------------------------------------------------ */
export function SubscriptionTools({
  userId,
  sub,
  plans,
  canMoney,
}: {
  userId: string;
  sub: { subId: string; status: string; rawStatus: string; expiresAt: string | null; amount: number; refunded: number };
  plans: PlanOption[];
  canMoney: boolean;
}) {
  const [open, setOpen] = useState<"none" | "edit" | "refund">("none");
  const [day, setDay] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const refundable = Math.max(0, sub.amount - sub.refunded);
  const canRefund = canMoney && sub.status !== "pending" && refundable > 0;

  function plus(days: number) {
    const base = Math.max(Date.now(), sub.expiresAt ? Date.parse(sub.expiresAt) : 0);
    setDay(new Date(base + days * 86400000).toISOString().slice(0, 10));
  }

  return (
    <div className="mt-4 border-t border-qcm-line pt-4 dark:border-white/10">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={ghostBtn} aria-expanded={open === "edit"} onClick={() => {
            setNotice(null);
            setOpen(open === "edit" ? "none" : "edit");
          }} data-testid="open-edit">
          Edit subscription
        </button>
        {canRefund && (
          <button type="button" className={ghostBtn} aria-expanded={open === "refund"} onClick={() => {
            setNotice(null);
            setOpen(open === "refund" ? "none" : "refund");
          }} data-testid="open-refund">
            Refund to wallet
          </button>
        )}
      </div>

      {notice && (
        <p role="status" className="mt-3 text-sm font-medium text-qcm-teal" data-testid="action-ok">
          {notice}
        </p>
      )}

      {open === "edit" && (
        <div className="mt-4">
          <ConfirmForm
            testid="edit-form"
            action={updateSubscription}
            okText="Subscription updated."
            reviewLabel="Review change"
            confirmLabel="Confirm change"
            hidden={{ user_id: userId, sub_id: sub.subId }}
            onDone={(t) => {
              setDay("");
              setOpen("none");
              setNotice(t);
            }}
            summarize={(fd) => {
              const parts: string[] = [];
              const st = String(fd.get("status") ?? "");
              if (st) parts.push(`set the status to “${st === "expired" ? "ended now" : st}”`);
              if (fd.get("expires_day")) parts.push(`set the end date to ${fd.get("expires_day")}`);
              if (fd.get("plan_id")) parts.push(`move it to ${planName(plans, String(fd.get("plan_id")))}`);
              return parts.length ? `You are about to ${parts.join(", ")}. Reason: “${String(fd.get("reason") ?? "")}”.` : "Nothing selected yet.";
            }}
          >
            <label className={label} htmlFor={`day-${sub.subId}`}>
              New end date
            </label>
            <input id={`day-${sub.subId}`} name="expires_day" type="date" value={day} onChange={(e) => setDay(e.target.value)} className={input} />
            <div className="mt-2 flex flex-wrap gap-2" aria-label="Quick extend">
              {[30, 90, 182, 365].map((d) => (
                <button key={d} type="button" onClick={() => plus(d)} className="rounded-full border border-qcm-line px-3 py-1 text-xs font-semibold text-foreground hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10">
                  +{d} days
                </button>
              ))}
            </div>

            <label className={`${label} mt-4`} htmlFor={`st-${sub.subId}`}>
              Status
            </label>
            <select id={`st-${sub.subId}`} name="status" defaultValue="" className={input}>
              <option value="">Keep as it is</option>
              <option value="active">Active (needs an end date in the future)</option>
              <option value="canceled">Canceled</option>
              <option value="expired">End it now</option>
            </select>

            <label className={`${label} mt-4`} htmlFor={`pl-${sub.subId}`}>
              Move to another plan
            </label>
            <select id={`pl-${sub.subId}`} name="plan_id" defaultValue="" className={input}>
              <option value="">Keep the current plan</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>

            <label className={`${label} mt-4`} htmlFor={`rs-${sub.subId}`}>
              Reason (saved in the history)
            </label>
            <input id={`rs-${sub.subId}`} name="reason" required minLength={3} maxLength={300} placeholder="e.g. Student paid by cash at the office" className={input} />
          </ConfirmForm>
        </div>
      )}

      {open === "refund" && canRefund && (
        <div className="mt-4">
          <ConfirmForm
            testid="refund-form"
            action={refundSubscription}
            okText="Refunded to the student's wallet."
            reviewLabel="Review refund"
            confirmLabel="Confirm refund"
            hidden={{ user_id: userId, sub_id: sub.subId }}
            onDone={(t) => {
              setOpen("none");
              setNotice(t);
            }}
            summarize={(fd) =>
              `You are about to put ${dzd(Number(fd.get("amount")))} back in the student's wallet${fd.get("cancel") === "on" ? " and cancel this subscription" : " (the subscription stays active)"}. Reason: “${String(fd.get("reason") ?? "")}”.`
            }
          >
            <p className="text-sm text-qcm-muted dark:text-foreground/60">
              Paid {dzd(sub.amount)}
              {sub.refunded > 0 ? `, already refunded ${dzd(sub.refunded)}` : ""}. You can refund up to <strong>{dzd(refundable)}</strong>.
            </p>
            <label className={`${label} mt-3`} htmlFor={`ra-${sub.subId}`}>
              Amount to refund (DZD)
            </label>
            <input id={`ra-${sub.subId}`} name="amount" type="number" required min={1} max={refundable} step="any" defaultValue={refundable} className={input} />
            <label className="mt-3 flex items-center gap-2 text-sm text-foreground">
              <input type="checkbox" name="cancel" defaultChecked className="size-4" /> Also cancel this subscription
            </label>
            <label className={`${label} mt-3`} htmlFor={`rr-${sub.subId}`}>
              Reason (saved in the history)
            </label>
            <input id={`rr-${sub.subId}`} name="reason" required minLength={3} maxLength={300} placeholder="e.g. Bought the wrong year" className={input} />
          </ConfirmForm>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Wallet adjust (super admin)                                         */
/* ------------------------------------------------------------------ */
export function WalletAdjust({ userId, balance }: { userId: string; balance: number }) {
  return (
    <div className="mt-4 border-t border-qcm-line pt-4 dark:border-white/10">
      <h4 className="text-sm font-semibold text-foreground">Adjust balance</h4>
      <div className="mt-2">
        <ConfirmForm
          testid="wallet-form"
          action={adjustWallet}
          okText="Wallet updated."
          reviewLabel="Review"
          confirmLabel="Confirm"
          hidden={{ user_id: userId }}
          summarize={(fd) => {
            const amount = Number(fd.get("amount"));
            const credit = fd.get("kind") === "credit";
            const after = balance + (credit ? amount : -amount);
            return `${credit ? "Add" : "Take"} ${dzd(amount)} ${credit ? "to" : "from"} this wallet. The balance goes from ${dzd(balance)} to ${dzd(after)}. Reason: “${String(fd.get("reason") ?? "")}”.`;
          }}
        >
          <div className="flex gap-4 text-sm text-foreground" role="radiogroup" aria-label="Type">
            <label className="flex items-center gap-2">
              <input type="radio" name="kind" value="credit" defaultChecked /> Add money
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="kind" value="debit" /> Take money
            </label>
          </div>
          <label className={`${label} mt-3`} htmlFor="wa-amount">
            Amount (DZD)
          </label>
          <input id="wa-amount" name="amount" type="number" required min={1} max={1000000} step="any" className={input} />
          <label className={`${label} mt-3`} htmlFor="wa-reason">
            Reason (saved in the history)
          </label>
          <input id="wa-reason" name="reason" required minLength={3} maxLength={300} placeholder="e.g. Cash top-up at the office" className={input} />
        </ConfirmForm>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Give a free subscription                                            */
/* ------------------------------------------------------------------ */
export function GrantForm({ userId, plans }: { userId: string; plans: PlanOption[] }) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  return (
    <div className="mt-6">
      {notice && (
        <p role="status" className="mb-3 text-sm font-medium text-qcm-teal" data-testid="action-ok">
          {notice}
        </p>
      )}
      <button type="button" className={ghostBtn} aria-expanded={open} onClick={() => {
          setNotice(null);
          setOpen(!open);
        }}
        data-testid="open-grant">
        Give a free subscription
      </button>
      {open && (
        <div className="mt-3 rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10">
          <ConfirmForm
            testid="grant-form"
            action={grantSubscription}
            okText="Subscription given."
            reviewLabel="Review"
            confirmLabel="Confirm"
            hidden={{ user_id: userId }}
            onDone={(t) => {
              setOpen(false);
              setNotice(t);
            }}
            summarize={(fd) =>
              `Give this student ${planName(plans, String(fd.get("plan_id")))} for free${fd.get("expires_day") ? `, until ${fd.get("expires_day")}` : ", for the normal length of the plan"}. It will not count as revenue. Reason: “${String(fd.get("reason") ?? "")}”.`
            }
          >
            <label className={label} htmlFor="gr-plan">
              Plan
            </label>
            <select id="gr-plan" name="plan_id" required defaultValue="" className={input}>
              <option value="" disabled>
                Choose a plan…
              </option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <label className={`${label} mt-3`} htmlFor="gr-day">
              End date (optional — leave empty for the plan&apos;s normal length)
            </label>
            <input id="gr-day" name="expires_day" type="date" className={input} />
            <label className={`${label} mt-3`} htmlFor="gr-reason">
              Reason (saved in the history)
            </label>
            <input id="gr-reason" name="reason" required minLength={3} maxLength={300} placeholder="e.g. Prize winner" className={input} />
          </ConfirmForm>
        </div>
      )}
    </div>
  );
}
