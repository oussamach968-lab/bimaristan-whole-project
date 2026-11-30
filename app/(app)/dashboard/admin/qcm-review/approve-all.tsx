"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck } from "lucide-react";

import { approveAllQuestions } from "./actions";

/** "Approve & publish all": two taps (button, then confirm) so it can't happen by accident. */
export function ApproveAllBar({ ids }: { ids: string[] }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const n = ids.length;

  function run() {
    setMessage(null);
    startTransition(async () => {
      const res = await approveAllQuestions(ids);
      setConfirming(false);
      if (res.ok) {
        setMessage({ ok: true, text: `${res.count} question${res.count === 1 ? "" : "s"} published.` });
        router.refresh();
      } else {
        setMessage({ ok: false, text: res.error });
      }
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-3" data-testid="approve-all-bar">
      {!confirming ? (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          disabled={pending}
          data-testid="approve-all"
          className="inline-flex items-center gap-1.5 rounded-lg bg-qcm-teal px-5 py-2 text-sm font-semibold text-white hover:bg-qcm-teal/90 disabled:opacity-60"
        >
          <CheckCheck className="size-4" aria-hidden /> Approve &amp; publish all ({n})
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-qcm-teal/40 bg-qcm-teal/10 px-3 py-2" role="group" aria-label="Confirm publishing all">
          <span className="text-sm font-medium text-foreground">
            Publish {n} question{n === 1 ? "" : "s"} to students now?
          </span>
          <button
            type="button"
            onClick={run}
            disabled={pending}
            data-testid="approve-all-confirm"
            className="rounded-lg bg-qcm-teal px-4 py-1.5 text-sm font-semibold text-white hover:bg-qcm-teal/90 disabled:opacity-60"
          >
            {pending ? "Publishing…" : "Yes, publish all"}
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            disabled={pending}
            className="rounded-lg border border-qcm-line px-4 py-1.5 text-sm font-medium text-foreground hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/5"
          >
            Cancel
          </button>
        </div>
      )}
      {message && (
        <p role="status" data-testid="approve-all-msg" className={`text-sm font-medium ${message.ok ? "text-qcm-teal" : "text-red-600"}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
