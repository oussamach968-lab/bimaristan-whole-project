"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";

import { cleanSavedCopies } from "./actions";

export function CleanButton({ disabled, label }: { disabled: boolean; label: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div>
      <button
        type="button"
        disabled={disabled || pending}
        onClick={() => {
          if (!window.confirm("Delete all saved watermark copies? Your original files are not touched, and students keep reading normally.")) return;
          start(async () => {
            const r = await cleanSavedCopies();
            setMsg(r.ok ? { ok: true, t: r.message } : { ok: false, t: r.error });
            router.refresh();
          });
        }}
        className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
        data-testid="clean-copies"
      >
        <Trash2 className="size-4" aria-hidden /> {pending ? "Deleting… (this can take a minute)" : label}
      </button>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-2 text-sm ${msg.ok ? "text-qcm-teal" : "text-red-700"}`} data-testid="clean-msg">{msg.t}</p>}
    </div>
  );
}
