"use client";

import { useState, useTransition } from "react";
import { UserPlus } from "lucide-react";

import { addAmbassador } from "./actions";

export function AddAmbassador() {
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10"
      data-testid="amb-add"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          setMsg(null);
          const r = await addAmbassador(String(fd.get("email") ?? ""), String(fd.get("code") ?? ""));
          if (!r.ok) setMsg(r.error);
          else window.location.assign(`/dashboard/admin/ambassadors/${r.id}`);
        });
      }}
    >
      <label className="min-w-[220px] flex-1 text-sm font-medium text-foreground">
        Student&apos;s email
        <input name="email" type="email" required className="mt-1 h-10 w-full rounded-lg border border-qcm-line bg-card px-3 text-sm dark:border-white/15" data-testid="amb-add-email" />
      </label>
      <label className="w-44 text-sm font-medium text-foreground">
        Code
        <input name="code" required maxLength={20} placeholder="AMINE" className="mt-1 h-10 w-full rounded-lg border border-qcm-line bg-card px-3 text-sm uppercase dark:border-white/15" data-testid="amb-add-code" />
      </label>
      <button type="submit" disabled={pending} className="inline-flex h-10 items-center gap-2 rounded-lg bg-qcm-blue px-4 text-sm font-semibold text-white disabled:opacity-60" data-testid="amb-add-btn">
        <UserPlus className="size-4" aria-hidden /> Make ambassador
      </button>
      {msg && <p role="alert" className="basis-full text-sm text-red-700" data-testid="amb-add-msg">{msg}</p>}
    </form>
  );
}
