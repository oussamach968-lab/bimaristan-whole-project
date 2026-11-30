"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";

import { approveManualPayment, rejectManualPayment } from "../actions";

export type CardData = {
  id: string;
  title: string;
  amount: string;
  method: string;
  studentName: string;
  studentPhone: string | null;
  facultyName: string | null;
  payeeName: string | null;
  submittedAt: string | null;
  proofUrl: string | null;
};

export function ReviewCard({ d }: { d: CardData }) {
  const router = useRouter();
  const [rejecting, setRejecting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function approve() {
    setError(null);
    startTransition(async () => {
      const res = await approveManualPayment(d.id);
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  }
  function reject() {
    setError(null);
    startTransition(async () => {
      const res = await rejectManualPayment(d.id, reason);
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  }

  return (
    <li className="rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10" data-testid="review-card">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-[minmax(0,1fr)_200px]">
        <div className="min-w-0">
          <p className="break-words font-semibold text-foreground" data-testid="review-title">{d.title}</p>
          <p className="mt-1 text-2xl font-bold text-foreground" data-testid="review-amount">{d.amount}</p>
          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex flex-wrap gap-x-2"><dt className="text-qcm-muted dark:text-muted-foreground">Student</dt><dd className="font-medium text-foreground" data-testid="review-student">{d.studentName}</dd></div>
            {d.studentPhone && <div className="flex flex-wrap gap-x-2"><dt className="text-qcm-muted dark:text-muted-foreground">Phone</dt><dd className="text-foreground">{d.studentPhone}</dd></div>}
            <div className="flex flex-wrap gap-x-2"><dt className="text-qcm-muted dark:text-muted-foreground">Paid with</dt><dd className="text-foreground">{d.method}{d.payeeName ? ` to ${d.payeeName}` : ""}</dd></div>
            {d.facultyName && <div className="flex flex-wrap gap-x-2"><dt className="text-qcm-muted dark:text-muted-foreground">Faculty</dt><dd className="text-foreground">{d.facultyName}</dd></div>}
            {d.submittedAt && <div className="flex flex-wrap gap-x-2"><dt className="text-qcm-muted dark:text-muted-foreground">Sent</dt><dd className="text-foreground">{new Date(d.submittedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</dd></div>}
          </dl>
        </div>
        {d.proofUrl ? (
          <a href={d.proofUrl} target="_blank" rel="noopener noreferrer" className="block self-start overflow-hidden rounded-lg border border-qcm-line dark:border-white/15" data-testid="review-proof">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={d.proofUrl} alt={`Payment proof from ${d.studentName}`} className="max-h-56 w-full object-cover" />
            <span className="block bg-black/5 px-2 py-1 text-center text-xs font-medium text-foreground dark:bg-white/10">Open full size</span>
          </a>
        ) : (
          <p className="self-start rounded-lg bg-black/5 p-3 text-center text-xs text-qcm-muted dark:bg-white/10">Proof image not available</p>
        )}
      </div>

      {error && <p role="alert" data-testid="review-error" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}

      {!rejecting && !confirming && (
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={pending}
            data-testid="paid-btn"
            className="inline-flex items-center gap-1.5 rounded-lg bg-qcm-teal px-5 py-2.5 text-sm font-semibold text-white hover:bg-qcm-teal/90 disabled:opacity-60"
          >
            <Check className="size-4" aria-hidden /> Paid
          </button>
          <button
            type="button"
            onClick={() => setRejecting(true)}
            disabled={pending}
            data-testid="reject-btn"
            className="inline-flex items-center gap-1.5 rounded-lg border border-qcm-line px-5 py-2.5 text-sm font-medium text-foreground hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/5"
          >
            <X className="size-4" aria-hidden /> Reject
          </button>
        </div>
      )}

      {confirming && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-qcm-teal/40 bg-qcm-teal/10 px-3 py-2" role="group" aria-label="Confirm payment">
          <span className="min-w-0 flex-1 basis-56 text-sm text-foreground">Did {d.amount} really arrive? This activates the student&apos;s access now.</span>
          <button type="button" onClick={approve} disabled={pending} data-testid="paid-confirm" className="rounded-lg bg-qcm-teal px-4 py-2 text-sm font-semibold text-white hover:bg-qcm-teal/90 disabled:opacity-60">
            {pending ? "Activating…" : "Yes, it is paid"}
          </button>
          <button type="button" onClick={() => setConfirming(false)} disabled={pending} className="rounded-lg border border-qcm-line px-4 py-2 text-sm font-medium text-foreground dark:border-white/15">Cancel</button>
        </div>
      )}

      {rejecting && (
        <div className="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 dark:border-red-500/30 dark:bg-red-500/10">
          <label htmlFor={`why-${d.id}`} className="text-sm font-medium text-foreground">Why? (the student will read this)</label>
          <textarea
            id={`why-${d.id}`}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            maxLength={300}
            data-testid="reject-reason"
            placeholder="e.g. The amount on the receipt is lower than the price."
            className="mt-2 w-full rounded-lg border border-qcm-line bg-card p-2 text-base text-foreground outline-none focus:border-qcm-blue dark:border-white/15"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={reject} disabled={pending} data-testid="reject-confirm" className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">
              {pending ? "Rejecting…" : "Reject payment"}
            </button>
            <button type="button" onClick={() => setRejecting(false)} disabled={pending} className="rounded-lg border border-qcm-line px-4 py-2 text-sm font-medium text-foreground dark:border-white/15">Cancel</button>
          </div>
        </div>
      )}
    </li>
  );
}
