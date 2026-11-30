"use client";

import { useState, useTransition } from "react";
import { Timer } from "lucide-react";

import { setAdRotateSeconds } from "./actions";

/** One setting: seconds before the next ad shows (dashboard banner + exam calculator strip). */
export function RotateSetting({ seconds }: { seconds: number }) {
  const [v, setV] = useState(String(seconds));
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10"
      data-testid="ad-rotate-form"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await setAdRotateSeconds(Number(v));
          setMsg(r.ok ? { ok: true, t: "Saved." } : { ok: false, t: r.error });
        });
      }}
    >
      <Timer className="mb-2.5 size-5 text-qcm-blue" aria-hidden />
      <label className="text-sm font-medium text-foreground">
        Next ad every (seconds)
        <input type="number" min={3} max={120} value={v} onChange={(e) => setV(e.target.value)} className="mt-1 block h-10 w-28 rounded-lg border border-qcm-line bg-card px-3 text-sm dark:border-white/15" data-testid="ad-rotate-seconds" />
      </label>
      <button type="submit" disabled={pending} className="h-10 rounded-lg bg-qcm-blue px-4 text-sm font-semibold text-white disabled:opacity-60" data-testid="ad-rotate-save">Save</button>
      <p className="basis-full text-xs text-qcm-muted">When several ads run in the same place they loop, each staying this long (dashboard banner and exam calculator strip).</p>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`basis-full text-sm ${msg.ok ? "text-qcm-teal" : "text-red-700"}`} data-testid="ad-rotate-msg">{msg.t}</p>}
    </form>
  );
}
