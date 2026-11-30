"use client";

import { useState, useTransition } from "react";

import type { SubFaculty, SubYear } from "@/lib/subscription-types";
import { createPlan } from "./actions";

export function CreatePlanForm({
  faculties,
  years,
}: {
  faculties: SubFaculty[];
  years: SubYear[];
}) {
  const [facultyId, setFacultyId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  const facultyYears = years.filter((y) => y.facultyId === facultyId);

  return (
    <form
      action={(fd) =>
        startTransition(async () => {
          setError(null);
          setDone(false);
          const res = await createPlan(fd);
          if (!res.ok) setError(res.error);
          else setDone(true);
        })
      }
      className="rounded-xl border border-qcm-line bg-card p-6 dark:border-white/10"
    >
      <h2 className="text-lg font-semibold text-foreground">Create a plan</h2>
      <p className="mt-1 text-sm text-qcm-muted dark:text-foreground/60">
        Each plan is one faculty + year + duration + price (DZD).
      </p>

      <label className="mt-5 block text-sm font-medium text-foreground">Faculty</label>
      <select
        name="faculty_id"
        value={facultyId}
        onChange={(e) => setFacultyId(e.target.value)}
        className="mt-2 h-11 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground dark:border-white/15"
      >
        <option value="">Select faculty…</option>
        {faculties.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </select>

      <label className="mt-4 block text-sm font-medium text-foreground">Year</label>
      <select
        name="year_id"
        disabled={!facultyId}
        className="mt-2 h-11 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground disabled:opacity-50 dark:border-white/15"
      >
        <option value="">Select year…</option>
        {facultyYears.map((y) => (
          <option key={y.id} value={y.id}>
            {y.label}
          </option>
        ))}
      </select>

      <label className="mt-4 block text-sm font-medium text-foreground">Duration</label>
      <select
        name="duration"
        className="mt-2 h-11 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground dark:border-white/15"
      >
        <option value="1month">1 Month</option>
        <option value="6months">6 Months</option>
        <option value="1year">1 Year</option>
      </select>

      <label className="mt-4 block text-sm font-medium text-foreground">Price (DZD)</label>
      <input
        name="price"
        type="number"
        min={1}
        placeholder="e.g., 3000"
        className="mt-2 h-11 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground dark:border-white/15"
      />

      {error && <p className="mt-4 text-sm font-medium text-destructive">{error}</p>}
      {done && <p className="mt-4 text-sm font-medium text-qcm-teal">Plan created.</p>}

      <button
        type="submit"
        disabled={pending}
        className="mt-5 inline-flex items-center justify-center rounded-lg bg-qcm-blue px-6 py-3 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60"
      >
        {pending ? "Creating…" : "Create plan"}
      </button>
    </form>
  );
}
