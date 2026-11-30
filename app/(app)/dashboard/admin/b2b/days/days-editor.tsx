"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { setPromoDay, setPromoMonth } from "../actions";
import { cn } from "@/lib/utils";

export type AdminDay = { day: string; exam: boolean; requestId: string | null; who: string | null; status: string | null };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function DaysEditor({ days }: { days: AdminDay[] }) {
  const router = useRouter();
  const [map, setMap] = useState(() => new Map(days.map((d) => [d.day, d])));
  const today = new Date().toISOString().slice(0, 10);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [y, m] = month.split("-").map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const cells = [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)] as (string | null)[];
  const shift = (k: number) => setMonth(new Date(Date.UTC(y, m - 1 + k, 1)).toISOString().slice(0, 7));
  const stats = useMemo(() => {
    const inMonth = Array.from(map.values()).filter((d) => d.day.startsWith(month));
    return { open: inMonth.filter((d) => !d.requestId).length, taken: inMonth.filter((d) => d.requestId).length };
  }, [map, month]);

  const cycle = (day: string) => {
    const cur = map.get(day);
    if (cur?.requestId || day <= today) return;
    const next: "closed" | "open" | "exam" = !cur ? "open" : cur.exam ? "closed" : "exam";
    const copy = new Map(map);
    if (next === "closed") copy.delete(day);
    else copy.set(day, { day, exam: next === "exam", requestId: null, who: null, status: null });
    setMap(copy);
    start(async () => {
      const r = await setPromoDay(day, next);
      if (!r.ok) {
        setMsg(r.error);
        router.refresh();
      }
    });
  };
  const bulk = (mode: "open_all" | "close_free") =>
    start(async () => {
      setMsg(null);
      const r = await setPromoMonth(month, mode);
      if (!r.ok) setMsg(r.error);
      else {
        const copy = new Map(map);
        for (const d of cells) {
          if (!d || d <= today) continue;
          const cur = copy.get(d);
          if (cur?.requestId) continue;
          if (mode === "open_all" && !cur) copy.set(d, { day: d, exam: false, requestId: null, who: null, status: null });
          if (mode === "close_free") copy.delete(d);
        }
        setMap(copy);
        router.refresh();
      }
    });

  return (
    <div className="max-w-3xl rounded-2xl border border-qcm-line bg-card p-4 dark:border-white/10 sm:p-5" data-testid="days-editor">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => shift(-1)} className="rounded-lg p-2 hover:bg-black/5" aria-label="Previous month"><ChevronLeft className="size-4" /></button>
          <p className="min-w-[140px] text-center font-semibold text-foreground" data-testid="admin-cal-month">{MONTHS[m - 1]} {y}</p>
          <button type="button" onClick={() => shift(1)} className="rounded-lg p-2 hover:bg-black/5" aria-label="Next month" data-testid="admin-cal-next"><ChevronRight className="size-4" /></button>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <button type="button" disabled={pending} onClick={() => bulk("open_all")} className="rounded-lg border border-qcm-line px-3 py-1.5 font-semibold dark:border-white/15" data-testid="open-month">Open every day</button>
          <button type="button" disabled={pending} onClick={() => bulk("close_free")} className="rounded-lg border border-qcm-line px-3 py-1.5 font-semibold dark:border-white/15">Close free days</button>
        </div>
      </div>
      <p className="mt-1 text-xs text-qcm-muted">{stats.open} open · {stats.taken} booked this month</p>
      <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-qcm-muted">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w) => <span key={w}>{w}</span>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (!d) return <span key={i} />;
          const info = map.get(d);
          const past = d <= today;
          const booked = !!info?.requestId;
          return (
            <div key={d} className="relative">
              <button
                type="button"
                disabled={past || booked}
                onClick={() => cycle(d)}
                data-testid="admin-day"
                data-day={d}
                data-state={booked ? "booked" : info ? (info.exam ? "exam" : "open") : "closed"}
                className={cn(
                  "flex h-16 w-full flex-col items-start justify-between rounded-lg border p-1.5 text-left text-xs sm:h-20",
                  past && "opacity-40",
                  !info && "border-dashed border-qcm-line text-qcm-muted dark:border-white/15",
                  info && !info.exam && !booked && "border-qcm-teal bg-qcm-teal/10 text-foreground",
                  info?.exam && !booked && "border-amber-400 bg-amber-50 text-foreground dark:bg-amber-500/10",
                  booked && (info?.status === "pending" ? "border-sky-400 bg-sky-50 dark:bg-sky-500/10" : "border-qcm-blue bg-qcm-blue/15")
                )}
              >
                <span className="font-bold tabular-nums">{Number(d.slice(8))}</span>
                <span className="w-full truncate text-[10px] font-semibold">
                  {booked ? `${info?.status === "pending" ? "⏳ " : "✓ "}${info?.who ?? ""}` : info ? (info.exam ? "Exam day" : "Open") : ""}
                </span>
              </button>
              {booked && info?.requestId && <Link href={`/dashboard/admin/b2b/${info.requestId}`} className="absolute inset-0" aria-label={`Request by ${info.who}`} />}
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-qcm-muted">
        <span>Dashed = closed</span><span className="text-qcm-teal">Green = open</span><span className="text-amber-700">Yellow = exam day</span><span className="text-sky-700">⏳ held (pending)</span><span className="text-qcm-blue">✓ taken</span>
      </div>
      {msg && <p role="alert" className="mt-2 text-sm text-red-700">{msg}</p>}
    </div>
  );
}
