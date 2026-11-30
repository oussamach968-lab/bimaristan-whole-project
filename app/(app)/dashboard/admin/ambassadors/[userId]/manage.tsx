"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { createGrant, payAmbassador, setGrantActive, updateAmbassador } from "../actions";

const input = "mt-1 h-10 w-full rounded-lg border border-qcm-line bg-card px-3 text-sm dark:border-white/15";

export function EditAmbassador({ userId, code, linkPct, codePct, active }: { userId: string; code: string; linkPct: number; codePct: number; active: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10"
      data-testid="amb-edit"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const r = await updateAmbassador(userId, { code: String(fd.get("code")), linkPct: Number(fd.get("link_pct")), codePct: Number(fd.get("code_pct")), active: fd.get("active") === "1" });
          setMsg(r.ok ? { ok: true, t: "Saved." } : { ok: false, t: r.error });
          if (r.ok) router.refresh();
        });
      }}
    >
      <p className="font-semibold text-foreground">Settings</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <label className="text-sm font-medium">Code<input name="code" defaultValue={code} className={`${input} uppercase`} data-testid="amb-edit-code" /></label>
        <label className="text-sm font-medium">Link %<input name="link_pct" type="number" step="0.5" min={0} max={50} defaultValue={linkPct} className={input} data-testid="amb-edit-link" /></label>
        <label className="text-sm font-medium">Code %<input name="code_pct" type="number" step="0.5" min={0} max={50} defaultValue={codePct} className={input} data-testid="amb-edit-codepct" /></label>
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm font-medium"><input type="checkbox" name="active" value="1" defaultChecked={active} data-testid="amb-edit-active" /> Active (untick to pause: new subscriptions are not credited)</label>
      <button type="submit" disabled={pending} className="mt-3 rounded-lg bg-qcm-blue px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" data-testid="amb-edit-save">Save</button>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-2 text-sm ${msg.ok ? "text-qcm-teal" : "text-red-700"}`} data-testid="amb-edit-msg">{msg.t}</p>}
    </form>
  );
}

export function NewGrant({ userId }: { userId: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10"
      data-testid="grant-form"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        start(async () => {
          const r = await createGrant(userId, { duration: String(fd.get("duration")), seats: Number(fd.get("seats")), expiresAt: String(fd.get("expires_at") || "") || null, note: String(fd.get("note") || "") || null });
          setMsg(r.ok ? { ok: true, t: "Link created." } : { ok: false, t: r.error });
          if (r.ok) {
            form.reset();
            router.refresh();
          }
        });
      }}
    >
      <p className="font-semibold text-foreground">New prepaid link</p>
      <p className="text-xs text-qcm-muted">The first students who open it get a free MCQ subscription of this length (each student once).</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-4">
        <label className="text-sm font-medium">Length
          <select name="duration" className={input} data-testid="grant-duration" defaultValue="1month">
            <option value="1month">1 month</option><option value="6months">6 months</option><option value="1year">1 year</option>
          </select>
        </label>
        <label className="text-sm font-medium">How many<input name="seats" type="number" min={1} max={1000} defaultValue={10} className={input} data-testid="grant-seats" /></label>
        <label className="text-sm font-medium">Until (optional)<input name="expires_at" type="date" className={input} /></label>
        <label className="text-sm font-medium">Note (private)<input name="note" maxLength={300} placeholder="paid 10 x 1500" className={input} /></label>
      </div>
      <button type="submit" disabled={pending} className="mt-3 rounded-lg bg-qcm-blue px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" data-testid="grant-create">Create the link</button>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-2 text-sm ${msg.ok ? "text-qcm-teal" : "text-red-700"}`} data-testid="grant-msg">{msg.t}</p>}
    </form>
  );
}

export function GrantToggle({ grantId, userId, active }: { grantId: string; userId: string; active: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} onClick={() => start(async () => { await setGrantActive(grantId, userId, !active); router.refresh(); })} className="text-xs font-semibold text-qcm-blue" data-testid="grant-toggle">
      {active ? "Close" : "Reopen"}
    </button>
  );
}

export function PayButton({ userId, owed }: { userId: string; owed: string }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-end gap-2" data-testid="amb-pay">
      <label className="min-w-[200px] flex-1 text-sm font-medium">How you paid (optional)<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="BaridiMob 12/11" className={input} /></label>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!window.confirm(`Record that you paid ${owed}?`)) return;
          start(async () => {
            const r = await payAmbassador(userId, note);
            setMsg(r.ok ? { ok: true, t: "Recorded." } : { ok: false, t: r.error });
            if (r.ok) router.refresh();
          });
        }}
        className="h-10 rounded-lg bg-qcm-teal px-4 text-sm font-semibold text-white disabled:opacity-60"
        data-testid="amb-pay-btn"
      >
        I paid {owed}
      </button>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`basis-full text-sm ${msg.ok ? "text-qcm-teal" : "text-red-700"}`} data-testid="amb-pay-msg">{msg.t}</p>}
    </div>
  );
}
