"use client";

import { useState, useTransition } from "react";

import { markSettlementSent } from "./actions";

/** "I sent it": the transfer reference and/or a photo of the receipt. */
export function SentForm({ id }: { id: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="mt-4 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setError(null);
        start(async () => {
          const r = await markSettlementSent(id, fd);
          if (r.ok) window.location.reload();
          else setError(r.error);
        });
      }}
    >
      <label className="block text-sm font-medium text-foreground">
        Transfer reference
        <input name="reference" placeholder="e.g. the BaridiMob transaction number" className="mt-1 h-10 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground dark:border-white/15" data-testid="sent-ref" />
      </label>
      <label className="block text-sm font-medium text-foreground">
        Photo of the receipt (optional)
        <input type="file" name="proof" accept="image/jpeg,image/png,image/webp" className="mt-1 block w-full text-sm" data-testid="sent-photo" />
      </label>
      {error && <p className="text-sm font-medium text-red-700 dark:text-red-300" role="alert" data-testid="sent-error">{error}</p>}
      <button type="submit" disabled={pending} className="rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60" data-testid="sent-btn">
        {pending ? "Sending…" : "I sent it"}
      </button>
    </form>
  );
}
