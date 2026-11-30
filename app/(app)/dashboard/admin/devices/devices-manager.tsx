"use client";

import { useState, useTransition } from "react";
import { Search, Trash2, Monitor } from "lucide-react";

import { findUserDevices, removeDevice, type LookupResult } from "./actions";
import type { DeviceRow } from "@/lib/devices";

function fmt(iso: string) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function DevicesManager() {
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<LookupResult | null>(null);
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [pending, startTransition] = useTransition();

  function search() {
    startTransition(async () => {
      const res = await findUserDevices(email);
      setResult(res);
      setDevices(res.ok ? res.devices : []);
    });
  }
  function remove(id: string) {
    startTransition(async () => {
      const res = await removeDevice(id);
      if (res.ok) setDevices((d) => d.filter((x) => x.id !== id));
    });
  }

  return (
    <div className="max-w-2xl">
      <div className="flex gap-2">
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && search()}
          placeholder="Student email"
          className="h-11 min-w-0 flex-1 rounded-lg border border-qcm-line bg-card px-3 text-sm text-foreground dark:border-white/15"
        />
        <button onClick={search} disabled={pending || !email.trim()} className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-qcm-blue px-5 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60">
          <Search className="size-4" /> {pending ? "…" : "Find"}
        </button>
      </div>

      {result && !result.ok && (
        <p className="mt-4 text-sm font-medium text-destructive">{result.error}</p>
      )}

      {result && result.ok && (
        <div className="mt-6">
          <p className="text-sm text-qcm-muted dark:text-foreground/60">
            <span className="font-semibold text-foreground">{result.name}</span> — {devices.length} of 2 device slots used
          </p>
          {devices.length === 0 ? (
            <p className="mt-3 rounded-lg border border-qcm-line p-4 text-sm text-qcm-muted dark:border-white/10 dark:text-muted-foreground">
              No devices registered. This student can log in on a new device.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {devices.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-4 rounded-lg border border-qcm-line bg-card p-4 dark:border-white/10">
                  <div className="flex items-center gap-3">
                    <span className="flex size-9 items-center justify-center rounded-lg bg-qcm-blue/10 text-qcm-blue">
                      <Monitor className="size-4" />
                    </span>
                    <div>
                      <p className="text-sm font-medium text-foreground">{d.label}</p>
                      <p className="text-xs text-qcm-muted dark:text-foreground/60">Last active {fmt(d.lastSeenAt)}</p>
                    </div>
                  </div>
                  <button onClick={() => remove(d.id)} disabled={pending} className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/40 px-3 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/5 disabled:opacity-60">
                    <Trash2 className="size-3.5" /> Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
