"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { setB2BStatus } from "../actions";

const ACTIONS: { to: string; label: string; cls: string }[] = [
  { to: "accepted", label: "Accept", cls: "bg-qcm-blue text-white" },
  { to: "paid", label: "Mark as paid", cls: "bg-qcm-teal text-white" },
  { to: "refused", label: "Refuse", cls: "border border-red-300 text-red-700" },
  { to: "cancelled", label: "Cancel", cls: "border border-qcm-line text-foreground dark:border-white/15" },
  { to: "pending", label: "Back to pending", cls: "border border-qcm-line text-foreground dark:border-white/15" },
];

export function StatusPanel({ id, status, note, kind }: { id: string; status: string; note: string | null; kind: string }) {
  const router = useRouter();
  const [text, setText] = useState(note ?? "");
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pending, start] = useTransition();
  const go = (to: string) =>
    start(async () => {
      setMsg(null);
      if ((to === "refused" || to === "cancelled") && kind === "promote" && !window.confirm("This frees the chosen days for other advertisers. Continue?")) return;
      const r = await setB2BStatus(id, to, text);
      if (!r.ok) setMsg({ ok: false, t: r.error });
      else {
        setMsg({ ok: true, t: "Saved." });
        router.refresh();
      }
    });
  return (
    <section className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10" data-testid="b2b-status-panel">
      <p className="font-semibold text-foreground">Handle this request</p>
      <label className="mt-3 block text-sm font-medium text-foreground">
        Private note (what you agreed, payment reference…)
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-qcm-line bg-card p-3 text-sm text-foreground dark:border-white/15" data-testid="b2b-note" />
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        {ACTIONS.filter((a) => a.to !== status).map((a) => (
          <button key={a.to} type="button" disabled={pending} onClick={() => go(a.to)} className={`rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-60 ${a.cls}`} data-testid={`b2b-set-${a.to}`}>
            {a.label}
          </button>
        ))}
      </div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-2 text-sm ${msg.ok ? "text-qcm-teal" : "text-red-700"}`} data-testid="b2b-status-msg">{msg.t}</p>}
    </section>
  );
}
