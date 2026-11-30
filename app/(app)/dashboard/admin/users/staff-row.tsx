"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2, Check, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { updateStaff, deleteStaff } from "./actions";
import { StaffAccountEditor, type StaffAccountData } from "./staff-account";

type StaffRow = {
  id: string;
  fullName: string | null;
  email: string;
  role: string;
  status: string;
};

const ROLE_BADGE: Record<string, string> = {
  super_admin: "bg-primary text-white",
  admin: "bg-primary text-white",
  mod: "bg-qcm-blue/15 text-qcm-blue",
  instructor: "bg-qcm-teal/15 text-qcm-teal",
  student: "bg-black/5 text-ink dark:bg-white/10 dark:text-foreground",
};

export function StaffRowItem({ row, isSelf, account = null }: { row: StaffRow; isSelf: boolean; account?: StaffAccountData }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [role, setRole] = useState(row.role);
  const [status, setStatus] = useState(row.status);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    setError(null);
    startTransition(async () => {
      const res = await updateStaff(row.id, role, status);
      if (!res.ok) setError(res.error);
      else { setEditing(false); router.refresh(); }
    });
  }
  function remove() {
    setError(null);
    startTransition(async () => {
      const res = await deleteStaff(row.id);
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  }

  return (
    <li className="p-4">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">
            {row.fullName || "—"}
            {isSelf && <span className="ml-2 text-xs text-qcm-muted dark:text-muted-foreground">(you)</span>}
          </p>
          <p className="truncate text-xs text-qcm-muted dark:text-foreground/60">{row.email}</p>
        </div>

        {!editing && (
          <div className="flex items-center gap-2">
            <span className={cn("rounded-full px-3 py-1 text-xs font-semibold", ROLE_BADGE[row.role] ?? ROLE_BADGE.student)}>
              {row.role}
            </span>
            {row.status !== "active" && (
              <span className="rounded-full bg-amber-500/15 px-2 py-1 text-xs font-medium text-amber-600 capitalize">
                {row.status}
              </span>
            )}
            {!isSelf && (
              <>
                <button onClick={() => setEditing(true)} aria-label="Edit" className="text-qcm-muted hover:text-qcm-blue dark:text-muted-foreground">
                  <Pencil className="size-4" />
                </button>
                <button onClick={() => setConfirmingDelete(true)} aria-label="Delete" className="text-qcm-muted hover:text-destructive dark:text-muted-foreground">
                  <Trash2 className="size-4" />
                </button>
              </>
            )}
          </div>
        )}

        {editing && (
          <div className="flex items-center gap-2">
            <select value={role} onChange={(e) => setRole(e.target.value)} className="h-9 rounded-lg border border-qcm-line bg-card px-2 text-sm dark:border-white/15">
              <option value="instructor">instructor</option>
              <option value="mod">mod</option>
              <option value="admin">admin</option>
              <option value="super_admin">super_admin</option>
            </select>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 rounded-lg border border-qcm-line bg-card px-2 text-sm dark:border-white/15">
              <option value="active">active</option>
              <option value="suspended">suspended</option>
              <option value="pending">pending</option>
            </select>
            <button onClick={save} disabled={pending} aria-label="Save" className="text-qcm-teal hover:opacity-80">
              <Check className="size-5" />
            </button>
            <button onClick={() => { setEditing(false); setRole(row.role); setStatus(row.status); }} aria-label="Cancel" className="text-qcm-muted hover:text-foreground dark:text-muted-foreground">
              <X className="size-5" />
            </button>
          </div>
        )}
      </div>

      {["instructor", "admin", "super_admin", "mod"].includes(row.role) && <StaffAccountEditor userId={row.id} account={account} />}

      {confirmingDelete && (
        <div className="mt-3 rounded-lg border border-destructive/30 bg-destructive/10 p-3">
          <p className="text-sm font-medium text-foreground">
            Remove {row.fullName || row.email}? They&apos;ll lose access and their courses &amp; QCM content will be reassigned to you. Their financial records are kept for accounting.
          </p>
          <div className="mt-2 flex gap-2">
            <button onClick={remove} disabled={pending} className="rounded-lg bg-destructive px-4 py-2 text-sm font-semibold text-white hover:bg-destructive/90 disabled:opacity-60">
              {pending ? "Removing…" : "Yes, remove & reassign"}
            </button>
            <button onClick={() => setConfirmingDelete(false)} className="rounded-lg border border-qcm-line px-4 py-2 text-sm font-medium text-foreground dark:border-white/15">
              Cancel
            </button>
          </div>
        </div>
      )}

      {error && <p className="mt-2 text-sm font-medium text-destructive">{error}</p>}
    </li>
  );
}
