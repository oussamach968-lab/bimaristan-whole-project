"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, UserMinus, UserPlus } from "lucide-react";

import { addFacultyMod, removeFacultyMod } from "./actions";

type Person = { id: string; name: string };

/** Moderators of one faculty: they fix its reported questions and make its exam blancs. No payments. */
export function FacultyMods({ facultyId, name, mods, options }: { facultyId: string; name: string; mods: Person[]; options: Person[] }) {
  const router = useRouter();
  const [pick, setPick] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const available = options.filter((o) => !mods.some((m) => m.id === o.id));

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setMsg(null);
      const r = await fn();
      if (!r.ok) setMsg(r.error ?? "Something went wrong.");
      else {
        setPick("");
        router.refresh();
      }
    });

  return (
    <div className="mt-4 border-t border-qcm-line pt-3 dark:border-white/10" data-testid="faculty-mods">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <ShieldCheck className="size-4 text-qcm-teal" aria-hidden /> Moderators
      </p>
      <p className="text-xs text-qcm-muted dark:text-muted-foreground">They fix this faculty&apos;s reported questions and make its exam blancs. They don&apos;t receive payments.</p>
      {mods.length > 0 && (
        <ul className="mt-2 flex flex-col gap-2">
          {mods.map((m) => (
            <li key={m.id} className="flex items-center gap-2 rounded-lg bg-black/[0.03] px-3 py-2 dark:bg-white/5" data-testid="mod-row">
              <span className="min-w-0 flex-1 break-words text-sm font-medium text-foreground">{m.name}</span>
              <button type="button" onClick={() => run(() => removeFacultyMod(facultyId, m.id))} disabled={pending} aria-label={`Remove ${m.name}`} data-testid="remove-mod" className="inline-flex size-9 items-center justify-center rounded-lg text-qcm-muted hover:bg-black/5 hover:text-red-600 dark:hover:bg-white/10">
                <UserMinus className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label={`Add a moderator for ${name}`} data-testid="mod-select" className="h-10 min-w-0 flex-1 basis-48 rounded-lg border border-qcm-line bg-card px-2 text-sm text-foreground dark:border-white/15">
          <option value="">{available.length ? "Choose a moderator…" : "No other moderator available"}</option>
          {available.map((o) => (
            <option key={o.id} value={o.id}>{o.name}</option>
          ))}
        </select>
        <button type="button" onClick={() => pick && run(() => addFacultyMod(facultyId, pick))} disabled={pending || !pick} data-testid="add-mod" className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-qcm-line px-4 text-sm font-semibold text-foreground hover:bg-black/5 disabled:opacity-50 dark:border-white/15">
          <UserPlus className="size-4" aria-hidden /> Add
        </button>
      </div>
      {msg && <p role="alert" className="mt-2 text-sm font-medium text-red-700 dark:text-red-300">{msg}</p>}
    </div>
  );
}
