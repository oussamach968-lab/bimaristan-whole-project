"use client";

import { useState, useTransition } from "react";
import { GripVertical, ChevronUp, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { reorderYears } from "@/app/(app)/dashboard/admin/qcm/actions";

type YearItem = { id: string; label: string; unitCount: number; isActive: boolean };

export function YearReorder({
  facultyId,
  initialYears,
}: {
  facultyId: string;
  initialYears: YearItem[];
}) {
  const router = useRouter();
  const [years, setYears] = useState(initialYears);
  const [pending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);

  function move(index: number, dir: -1 | 1) {
    const next = [...years];
    const swap = index + dir;
    if (swap < 0 || swap >= next.length) return;
    [next[index], next[swap]] = [next[swap], next[index]];
    setYears(next);
    setSaved(false);
  }

  function save() {
    startTransition(async () => {
      await reorderYears(years.map((y) => y.id));
      setSaved(true);
      router.refresh();
    });
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-xs text-qcm-muted dark:text-foreground/60">
          Use the arrows to reorder. Newest year should be at the top.
        </p>
        <button
          onClick={save}
          disabled={pending}
          className="rounded-lg bg-qcm-blue px-4 py-1.5 text-xs font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60"
        >
          {pending ? "Saving…" : saved ? "Saved ✓" : "Save order"}
        </button>
      </div>
      <ul className="space-y-2">
        {years.map((y, i) => (
          <li
            key={y.id}
            className="flex items-center gap-2 rounded-lg border border-qcm-line bg-card px-3 py-2.5 dark:border-white/10"
          >
            <GripVertical className="size-4 shrink-0 text-qcm-muted dark:text-muted-foreground" />
            <Link
              href={`/dashboard/admin/qcm/faculty/${facultyId}/year/${y.id}`}
              className="flex-1 text-sm font-medium text-foreground hover:text-qcm-blue"
            >
              {y.label}
              <span className="ml-2 text-xs text-qcm-muted dark:text-muted-foreground">{y.unitCount} units</span>
            </Link>
            <div className="flex flex-col">
              <button
                onClick={() => move(i, -1)}
                disabled={i === 0 || pending}
                className="rounded p-0.5 text-qcm-muted hover:text-foreground disabled:opacity-30 dark:text-muted-foreground"
                aria-label="Move up"
              >
                <ChevronUp className="size-3.5" />
              </button>
              <button
                onClick={() => move(i, 1)}
                disabled={i === years.length - 1 || pending}
                className="rounded p-0.5 text-qcm-muted hover:text-foreground disabled:opacity-30 dark:text-muted-foreground"
                aria-label="Move down"
              >
                <ChevronDown className="size-3.5" />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
