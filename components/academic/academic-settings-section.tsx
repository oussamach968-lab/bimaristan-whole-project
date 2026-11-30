"use client";

import { useState } from "react";
import { GraduationCap, Pencil } from "lucide-react";

import { AcademicWizard } from "@/components/academic/academic-wizard";
import type { AcademicCatalog, AcademicSummary } from "@/lib/academic-types";

import { T } from "@/components/i18n/lang-provider";
/** "Academic information" card on the settings page (students only). */
export function AcademicSettingsSection({
  catalog,
  summary,
}: {
  catalog: AcademicCatalog;
  summary: AcademicSummary | null;
}) {
  const [editing, setEditing] = useState(false);

  return (
    <section className="rounded-xl border border-qcm-line bg-card p-6 dark:border-white/10">
      <div className="flex items-start justify-between gap-4">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
          <GraduationCap className="size-5 text-qcm-blue" aria-hidden /> <T>Academic information</T>
        </h2>
        {!editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-qcm-blue hover:bg-qcm-tintbg dark:hover:bg-qcm-blue/15"
          >
            <Pencil className="size-4" aria-hidden /> <T>Edit</T>
          </button>
        )}
      </div>

      {editing ? (
        <div className="mt-6">
          <AcademicWizard
            catalog={catalog}
            mode="settings"
            initialProgramId={summary?.programId ?? null}
            initialYearId={summary?.yearId ?? null}
            onSaved={() => setEditing(false)}
            onCancel={() => setEditing(false)}
          />
        </div>
      ) : summary ? (
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-qcm-muted dark:text-foreground/60"><T>Discipline</T></dt>
            <dd className="text-right text-foreground"><T>{summary.disciplineName}</T></dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-qcm-muted dark:text-foreground/60"><T>University</T></dt>
            <dd className="text-right text-foreground"><T>{summary.universityName}</T></dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-qcm-muted dark:text-foreground/60"><T>Academic year</T></dt>
            <dd className="text-right text-foreground"><T>{summary.yearLabel}</T></dd>
          </div>
        </dl>
      ) : (
        <p className="mt-4 text-sm text-qcm-muted dark:text-foreground/60">
          <T>Your academic details couldn&apos;t be displayed. Use Edit to review them.</T>
        </p>
      )}
    </section>
  );
}
