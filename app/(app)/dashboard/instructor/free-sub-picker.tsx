"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, GraduationCap } from "lucide-react";

import { cn } from "@/lib/utils";
import type { SubFaculty, SubYear } from "@/lib/subscription-types";
import { setInstructorFreeSub } from "./free-sub-actions";

export function FreeSubPicker({
  faculties,
  years,
  current,
  facultyName,
  yearLabel,
}: {
  faculties: SubFaculty[];
  years: SubYear[];
  current: { facultyId: string; yearId: string } | null;
  facultyName: string | null;
  yearLabel: string | null;
}) {
  const router = useRouter();
  const [facultyId, setFacultyId] = useState<string | null>(current?.facultyId ?? null);
  const [yearId, setYearId] = useState<string | null>(current?.yearId ?? null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const facultyYears = useMemo(
    () => years.filter((y) => y.facultyId === facultyId),
    [years, facultyId]
  );

  function claim() {
    if (!facultyId || !yearId) return;
    setError(null);
    startTransition(async () => {
      const res = await setInstructorFreeSub(facultyId, yearId);
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  }

  return (
    <div className="rounded-xl border border-qcm-line bg-card p-6 dark:border-white/10">
      <div className="flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-xl bg-qcm-teal/10 text-qcm-teal">
          <GraduationCap className="size-5" />
        </span>
        <div>
          <h2 className="font-semibold text-foreground">Your free QCM access</h2>
          <p className="text-sm text-qcm-muted dark:text-foreground/60">
            As an instructor, you get free access to one faculty &amp; year&apos;s QCMs.
          </p>
        </div>
      </div>

      {current && facultyName && yearLabel && (
        <div className="mt-4 flex items-center gap-2 rounded-lg bg-qcm-teal/10 px-4 py-3 text-sm">
          <Check className="size-4 text-qcm-teal" />
          <span className="text-foreground">
            Active: <strong>{facultyName}</strong> · {yearLabel}
          </span>
        </div>
      )}

      <div className="mt-5">
        <p className="text-sm font-medium text-foreground">Faculty</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {faculties.map((f) => (
            <button
              key={f.id}
              onClick={() => { setFacultyId(f.id); setYearId(null); }}
              className={cn(
                "rounded-full border px-4 py-2 text-sm font-medium transition-colors",
                facultyId === f.id
                  ? "border-qcm-blue bg-qcm-blue text-white"
                  : "border-qcm-line text-foreground hover:border-qcm-blue/40 dark:border-white/15"
              )}
            >
              {f.name}
            </button>
          ))}
        </div>
      </div>

      {facultyId && (
        <div className="mt-4">
          <p className="text-sm font-medium text-foreground">Year</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {facultyYears.length === 0 && (
              <p className="text-sm text-qcm-muted dark:text-muted-foreground">No years for this faculty yet.</p>
            )}
            {facultyYears.map((y) => (
              <button
                key={y.id}
                onClick={() => setYearId(y.id)}
                className={cn(
                  "rounded-full border px-4 py-2 text-sm font-medium transition-colors",
                  yearId === y.id
                    ? "border-qcm-blue bg-qcm-blue text-white"
                    : "border-qcm-line text-foreground hover:border-qcm-blue/40 dark:border-white/15"
                )}
              >
                {y.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {error && <p className="mt-4 text-sm font-medium text-destructive">{error}</p>}

      <button
        onClick={claim}
        disabled={!facultyId || !yearId || pending}
        className="mt-5 inline-flex items-center justify-center rounded-lg bg-qcm-blue px-6 py-3 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-50"
      >
        {pending ? "Saving…" : current ? "Update my free access" : "Claim free access"}
      </button>
    </div>
  );
}
