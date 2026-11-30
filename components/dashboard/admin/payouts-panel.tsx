"use client";

import { useEffect, useState } from "react";

import {
  cancelSettlement,
  confirmSettlement,
  demandPayment,
  loadPayoutPanel,
  recordPaymentToInstructor,
  setInstructorPercent,
} from "@/app/(app)/dashboard/admin/instructors/payout-actions";

export type PanelSettlement = {
  id: string;
  direction: "to_platform" | "to_instructor";
  amount: number;
  status: "requested" | "sent" | "confirmed" | "cancelled";
  note: string | null;
  requestedAt: string;
  sentReference: string | null;
  proofUrl: string | null;
  sentAt: string | null;
  confirmedAt: string | null;
};

export type PanelSummary = {
  percent: number;
  collectedByInstructor: number;
  collectedByPlatform: number;
  instructorOwes: number;
  platformOwes: number;
  paidToPlatform: number;
  paidToInstructor: number;
  net: number;
};

const dz = (n: number) => `${Math.round(n).toLocaleString("en-US")} DZD`;
const day = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + 3_600_000);
  return `${d.getUTCDate()}/${d.getUTCMonth() + 1}/${d.getUTCFullYear()}`;
};

export const STATUS_LABEL: Record<PanelSettlement["status"], string> = {
  requested: "Asked, waiting for him",
  sent: "He says he sent it",
  confirmed: "Done",
  cancelled: "Cancelled",
};

export function PayoutsPanel(props: { instructorId: string; name: string; summary: PanelSummary; settlements: PanelSettlement[] }) {
  const { instructorId, name } = props;
  // The panel keeps its own copy and reloads it after each action, so it never shows old numbers.
  const [data, setData] = useState({ summary: props.summary, settlements: props.settlements });
  useEffect(() => setData({ summary: props.summary, settlements: props.settlements }), [props.summary, props.settlements]);
  const { summary, settlements } = data;
  const [busy, setBusy] = useState(false);
  const pending = busy;
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [percent, setPercent] = useState(String(summary.percent));
  const [amount, setAmount] = useState(String(Math.abs(summary.net)));
  const [note, setNote] = useState("");
  const open = settlements.find((s) => s.direction === "to_platform" && (s.status === "requested" || s.status === "sent")) ?? null;

  // A plain "busy" flag (not a React transition): the page's own background requests can
  // keep a transition open for a long time, which would leave the buttons greyed out.
  async function run(fn: () => Promise<{ ok: boolean; error?: string }>, okText: string) {
    setMsg(null);
    setBusy(true);
    try {
      const r = await fn();
      setMsg(r.ok ? { ok: true, text: okText } : { ok: false, text: r.error ?? "Something went wrong." });
      if (r.ok) {
        const fresh = await loadPayoutPanel(instructorId);
        if (fresh) {
          setData(fresh);
          setAmount(String(Math.abs(fresh.summary.net)));
          setPercent(String(fresh.summary.percent));
        }
      }
    } catch {
      setMsg({ ok: false, text: "Something went wrong. Try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-qcm-line bg-card p-5 dark:border-white/10" data-testid="payouts-panel">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Payouts</h2>
          <p className="text-sm text-qcm-muted dark:text-muted-foreground">Who owes whom, from confirmed course and pack sales.</p>
        </div>
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => setInstructorPercent(instructorId, Number(percent)), "Commission saved. It applies to new sales.");
          }}
        >
          <label className="text-xs font-medium text-foreground">
            Bimaristan commission (%)
            <input value={percent} onChange={(e) => setPercent(e.target.value)} inputMode="decimal" className="mt-1 block h-10 w-24 rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground dark:border-white/15" data-testid="percent-input" />
          </label>
          <button type="submit" disabled={pending} className="h-10 rounded-lg border border-qcm-line px-3 text-sm font-semibold text-foreground hover:bg-black/[0.03] disabled:opacity-60 dark:border-white/15" data-testid="percent-save">
            Save
          </button>
        </form>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-black/[0.03] p-3 text-sm dark:bg-white/5">
          <p className="font-semibold text-foreground">He received directly (BaridiMob / CCP)</p>
          <p className="mt-1 text-qcm-muted dark:text-muted-foreground">
            {dz(summary.collectedByInstructor)} → Bimaristan&apos;s share: <strong className="text-foreground">{dz(summary.instructorOwes)}</strong>
          </p>
          <p className="text-xs text-qcm-muted dark:text-muted-foreground">Already sent to Bimaristan: {dz(summary.paidToPlatform)}</p>
        </div>
        <div className="rounded-xl bg-black/[0.03] p-3 text-sm dark:bg-white/5">
          <p className="font-semibold text-foreground">Bimaristan received (wallet / SlickPay)</p>
          <p className="mt-1 text-qcm-muted dark:text-muted-foreground">
            {dz(summary.collectedByPlatform)} → his share: <strong className="text-foreground">{dz(summary.platformOwes)}</strong>
          </p>
          <p className="text-xs text-qcm-muted dark:text-muted-foreground">Already paid to him: {dz(summary.paidToInstructor)}</p>
        </div>
      </div>

      <p
        data-testid="payout-net"
        className={`mt-4 rounded-xl px-4 py-3 text-base font-semibold ${summary.net > 0 ? "bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-100" : summary.net < 0 ? "bg-blue-50 text-blue-900 dark:bg-blue-500/10 dark:text-blue-100" : "bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-100"}`}
      >
        {summary.net > 0 ? `${name} owes Bimaristan ${dz(summary.net)}` : summary.net < 0 ? `Bimaristan owes ${name} ${dz(-summary.net)}` : "All settled: nobody owes anything."}
      </p>

      {open ? (
        <div className="mt-4 rounded-xl border border-amber-300 p-4 dark:border-amber-500/30" data-testid="open-request">
          <p className="text-sm font-semibold text-foreground">
            Request of {dz(open.amount)} · {STATUS_LABEL[open.status]}
          </p>
          {open.status === "sent" && (
            <p className="mt-1 text-sm text-qcm-muted dark:text-muted-foreground">
              Sent on {day(open.sentAt)}
              {open.sentReference ? ` · reference: ${open.sentReference}` : ""}
              {open.proofUrl ? (
                <>
                  {" · "}
                  <a href={open.proofUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-qcm-blue underline" data-testid="open-proof">
                    see the photo
                  </a>
                </>
              ) : null}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={pending} onClick={() => run(() => confirmSettlement(open.id), "Marked as received.")} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600/90 disabled:opacity-60" data-testid="confirm-received">
              Money received
            </button>
            <button type="button" disabled={pending} onClick={() => run(() => cancelSettlement(open.id), "Request cancelled.")} className="rounded-lg border border-qcm-line px-4 py-2 text-sm font-semibold text-foreground disabled:opacity-60 dark:border-white/15" data-testid="cancel-request">
              Cancel request
            </button>
          </div>
        </div>
      ) : summary.net > 0 ? (
        <form
          className="mt-4 grid gap-2 sm:grid-cols-[140px_minmax(0,1fr)_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => demandPayment(instructorId, amount, note), "Request sent. He got a notification.");
          }}
        >
          <label className="text-xs font-medium text-foreground">
            Amount (DZD)
            <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric" className="mt-1 h-10 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground dark:border-white/15" data-testid="demand-amount" />
          </label>
          <label className="text-xs font-medium text-foreground">
            Message (optional)
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. October sales" className="mt-1 h-10 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground dark:border-white/15" />
          </label>
          <button type="submit" disabled={pending} className="h-10 rounded-lg bg-qcm-blue px-4 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60" data-testid="demand-btn">
            Demand payment
          </button>
        </form>
      ) : summary.net < 0 ? (
        <form
          className="mt-4 grid gap-2 sm:grid-cols-[140px_minmax(0,1fr)_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => recordPaymentToInstructor(instructorId, amount, note), "Payment recorded. He got a notification.");
          }}
        >
          <label className="text-xs font-medium text-foreground">
            Amount sent (DZD)
            <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric" className="mt-1 h-10 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground dark:border-white/15" data-testid="pay-amount" />
          </label>
          <label className="text-xs font-medium text-foreground">
            Transfer reference (optional)
            <input value={note} onChange={(e) => setNote(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground dark:border-white/15" />
          </label>
          <button type="submit" disabled={pending} className="h-10 rounded-lg bg-qcm-blue px-4 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60" data-testid="pay-btn">
            I paid him
          </button>
        </form>
      ) : null}

      {msg && (
        <p role="status" data-testid="payout-msg" className={`mt-3 text-sm font-medium ${msg.ok ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}`}>
          {msg.text}
        </p>
      )}

      {settlements.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm font-semibold text-qcm-blue">History ({settlements.length})</summary>
          <ul className="mt-2 divide-y divide-qcm-line text-sm dark:divide-white/10" data-testid="settlement-history">
            {settlements.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="text-foreground">
                  {s.direction === "to_platform" ? "He → Bimaristan" : "Bimaristan → him"} · <strong>{dz(s.amount)}</strong>
                  {s.sentReference ? <span className="text-qcm-muted dark:text-muted-foreground"> · ref {s.sentReference}</span> : null}
                </span>
                <span className="text-xs text-qcm-muted dark:text-muted-foreground">
                  {STATUS_LABEL[s.status]} · {day(s.confirmedAt ?? s.sentAt ?? s.requestedAt)}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
