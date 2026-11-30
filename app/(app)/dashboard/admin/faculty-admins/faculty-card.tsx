"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UserMinus, UserPlus } from "lucide-react";

import { addFacultyAdmin, removeFacultyAdmin } from "@/app/(app)/dashboard/payments/actions";

export type Responsible = { id: string; name: string; hasAccount: boolean };
export type AdminOption = { id: string; name: string };

export function FacultyCard({
  facultyId,
  name,
  responsibles,
  options,
  children,
}: {
  facultyId: string;
  name: string;
  responsibles: Responsible[];
  options: AdminOption[];
  /** the moderators part, shown under the responsibles */
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const [pick, setPick] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const available = options.filter((o) => !responsibles.some((r) => r.id === o.id));

  function add() {
    if (!pick) return;
    setMsg(null);
    startTransition(async () => {
      const res = await addFacultyAdmin(facultyId, pick);
      if (!res.ok) setMsg(res.error);
      else {
        setPick("");
        router.refresh();
      }
    });
  }
  function remove(userId: string) {
    setMsg(null);
    startTransition(async () => {
      const res = await removeFacultyAdmin(facultyId, userId);
      if (!res.ok) setMsg(res.error);
      else router.refresh();
    });
  }

  return (
    <li className="rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10" data-testid="faculty-card" data-faculty={name}>
      <h2 className="break-words text-base font-semibold text-foreground">{name}</h2>
      {responsibles.length === 0 ? (
        <p className="mt-2 text-sm text-qcm-muted dark:text-muted-foreground" data-testid="no-responsible">
          No responsible yet. MCQ subscription payments of this faculty go to the super admin.
        </p>
      ) : (
        <ul className="mt-2 flex flex-col gap-2">
          {responsibles.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-black/[0.03] px-3 py-2 dark:bg-white/5" data-testid="responsible-row">
              <span className="min-w-0 flex-1 break-words text-sm font-medium text-foreground">{r.name}</span>
              {!r.hasAccount && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">no payment account</span>}
              <button type="button" onClick={() => remove(r.id)} disabled={pending} aria-label={`Remove ${r.name}`} data-testid="remove-responsible" className="inline-flex size-9 items-center justify-center rounded-lg text-qcm-muted hover:bg-black/5 hover:text-red-600 dark:hover:bg-white/10">
                <UserMinus className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label={`Add a responsible for ${name}`} data-testid="responsible-select" className="h-10 min-w-0 flex-1 basis-48 rounded-lg border border-qcm-line bg-card px-2 text-sm text-foreground dark:border-white/15">
          <option value="">{available.length ? "Choose an admin…" : "No other admin available"}</option>
          {available.map((o) => (
            <option key={o.id} value={o.id}>{o.name}</option>
          ))}
        </select>
        <button type="button" onClick={add} disabled={pending || !pick} data-testid="add-responsible" className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-qcm-blue px-4 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-50">
          <UserPlus className="size-4" aria-hidden /> Add
        </button>
      </div>
      {msg && <p role="alert" data-testid="faculty-msg" className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700 dark:bg-red-500/10 dark:text-red-300">{msg}</p>}
      {children}
    </li>
  );
}
