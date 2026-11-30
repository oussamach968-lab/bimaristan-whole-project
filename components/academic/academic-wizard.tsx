"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  GraduationCap,
  Loader2,
} from "lucide-react";

import { saveAcademicProfile } from "@/app/onboarding/actions";
import type { AcademicCatalog } from "@/lib/academic-types";

import { T, useT } from "@/components/i18n/lang-provider";
type Mode = "onboarding" | "settings";

const STEPS = [
  { key: "discipline", label: "Discipline", icon: GraduationCap },
  { key: "university", label: "University", icon: Building2 },
  { key: "year", label: "Year", icon: CalendarDays },
  { key: "confirm", label: "Confirm", icon: ClipboardCheck },
] as const;

type Option = { id: string; label: string; hint?: string; disabled?: boolean };

/** Accessible card-style radio group (native radios: arrow keys + Space work). */
function ChoiceGroup({
  legend,
  name,
  options,
  value,
  onChange,
  emptyText,
}: {
  legend: string;
  name: string;
  options: Option[];
  value: string | null;
  onChange: (id: string) => void;
  emptyText: string;
}) {
  if (options.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-qcm-line p-6 text-center text-sm text-qcm-muted dark:border-white/15 dark:text-foreground/60">
        <T>{emptyText}</T>
      </p>
    );
  }
  return (
    <fieldset>
      <legend className="sr-only"><T>{legend}</T></legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {options.map((o) => (
          <label
            key={o.id}
            className={o.disabled ? "cursor-not-allowed" : "cursor-pointer"}
          >
            <input
              type="radio"
              name={name}
              value={o.id}
              checked={value === o.id}
              disabled={o.disabled}
              onChange={() => onChange(o.id)}
              className="peer sr-only"
            />
            <span
              className="flex min-h-[64px] items-center justify-between gap-3 rounded-xl border border-qcm-line bg-card px-4 py-3 transition-colors hover:border-qcm-blue peer-checked:border-qcm-blue peer-checked:bg-qcm-tintbg peer-focus-visible:ring-2 peer-focus-visible:ring-qcm-blue peer-focus-visible:ring-offset-2 peer-disabled:opacity-50 peer-disabled:hover:border-qcm-line dark:border-white/10 dark:peer-checked:bg-qcm-blue/15"
            >
              <span className="min-w-0">
                <span className="block font-semibold text-foreground"><T>{o.label}</T></span>
                {o.hint && (
                  <span className="block text-sm text-qcm-muted dark:text-foreground/60">
                    <T>{o.hint}</T>
                  </span>
                )}
              </span>
              <span
                aria-hidden
                className={`flex size-6 shrink-0 items-center justify-center rounded-full border ${
                  value === o.id
                    ? "border-qcm-blue bg-qcm-blue text-white"
                    : "border-qcm-line text-transparent dark:border-white/20"
                }`}
              >
                <Check className="size-4" />
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Stepper({ step }: { step: number }) {
  const tUi = useT();
  return (
    <nav aria-label={tUi("Progress")}>
      <ol className="flex items-center">
        {STEPS.map((s, i) => {
          const done = i < step;
          const current = i === step;
          const Icon = s.icon;
          return (
            <li
              key={s.key}
              className={`flex items-center ${i < STEPS.length - 1 ? "flex-1" : ""}`}
              aria-current={current ? "step" : undefined}
            >
              <span className="flex flex-col items-center gap-1.5">
                <span
                  className={`flex size-9 items-center justify-center rounded-full text-sm font-semibold ${
                    done
                      ? "bg-qcm-teal text-white"
                      : current
                        ? "bg-qcm-blue text-white"
                        : "bg-qcm-step text-qcm-muted dark:bg-white/10 dark:text-foreground/60"
                  }`}
                >
                  {done ? <Check className="size-4" aria-hidden /> : <Icon className="size-4" aria-hidden />}
                </span>
                <span
                  className={`text-xs font-medium ${
                    current ? "text-foreground" : "text-qcm-muted dark:text-foreground/60"
                  }`}
                >
                  <T>{s.label}</T>
                  <span className="sr-only">
                    {done ? <T>{" (completed)"}</T> : current ? <T>{" (current step)"}</T> : ""}
                  </span>
                </span>
              </span>
              {i < STEPS.length - 1 && (
                <span
                  aria-hidden
                  className={`mx-2 mb-5 h-0.5 flex-1 rounded ${
                    done ? "bg-qcm-teal" : "bg-qcm-step dark:bg-white/10"
                  }`}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function AcademicWizard({
  catalog,
  mode,
  initialProgramId = null,
  initialYearId = null,
  onSaved,
  onCancel,
}: {
  catalog: AcademicCatalog;
  mode: Mode;
  initialProgramId?: string | null;
  initialYearId?: string | null;
  onSaved?: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();

  // Only pre-select what is still selectable in the active catalog.
  const initialProgram = catalog.programs.find((p) => p.id === initialProgramId) ?? null;
  const initialYear =
    initialProgram && catalog.years.find((y) => y.id === initialYearId && y.programId === initialProgram.id)
      ? initialYearId
      : null;

  const [step, setStep] = useState(0);
  const [disciplineId, setDisciplineId] = useState<string | null>(initialProgram?.disciplineId ?? null);
  const [programId, setProgramId] = useState<string | null>(initialProgram?.id ?? null);
  const [yearId, setYearId] = useState<string | null>(initialYear);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSave] = useTransition();

  const headingRef = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(false);
  useEffect(() => {
    if (mounted.current) headingRef.current?.focus();
    else mounted.current = true;
  }, [step]);

  const programsForDiscipline = useMemo(
    () => catalog.programs.filter((p) => p.disciplineId === disciplineId),
    [catalog.programs, disciplineId]
  );
  const yearsForProgram = useMemo(
    () => catalog.years.filter((y) => y.programId === programId),
    [catalog.years, programId]
  );

  const discipline = catalog.disciplines.find((d) => d.id === disciplineId) ?? null;
  const program = catalog.programs.find((p) => p.id === programId) ?? null;
  const year = catalog.years.find((y) => y.id === yearId) ?? null;

  const disciplineOptions: Option[] = catalog.disciplines.map((d) => {
    const n = catalog.programs.filter((p) => p.disciplineId === d.id && catalog.years.some((y) => y.programId === p.id)).length;
    return {
      id: d.id,
      label: d.name,
      hint: n === 0 ? "No university available yet" : undefined,
      disabled: n === 0,
    };
  });
  const universityOptions: Option[] = programsForDiscipline
    .filter((p) => catalog.years.some((y) => y.programId === p.id))
    .map((p) => ({ id: p.id, label: p.universityName, hint: p.city ?? undefined }));
  const yearOptions: Option[] = yearsForProgram.map((y) => ({ id: y.id, label: y.label }));

  const canNext =
    (step === 0 && !!disciplineId) ||
    (step === 1 && !!programId) ||
    (step === 2 && !!yearId);

  function pickDiscipline(id: string) {
    if (id !== disciplineId) {
      setDisciplineId(id);
      setProgramId(null);
      setYearId(null);
    }
    setError(null);
  }
  function pickProgram(id: string) {
    if (id !== programId) {
      setProgramId(id);
      setYearId(null);
    }
    setError(null);
  }

  function confirm() {
    if (!programId || !yearId) return;
    setError(null);
    startSave(async () => {
      const res = await saveAcademicProfile(programId, yearId);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (mode === "onboarding") {
        router.replace("/dashboard");
        router.refresh();
      } else {
        onSaved?.();
        router.refresh();
      }
    });
  }

  const titles = [
    { h: "What do you study?", p: "Choose your discipline." },
    { h: "Which university?", p: `Universities offering ${discipline?.name ?? "this discipline"}.` },
    { h: "Which academic year?", p: `Years available at ${program?.universityName ?? "your university"}.` },
    { h: "Check your details", p: "Make sure everything is right, then confirm." },
  ][step];

  return (
    <div className="space-y-8">
      <Stepper step={step} />

      <section aria-labelledby="wizard-heading" className="space-y-5">
        <div>
          <h2
            id="wizard-heading"
            ref={headingRef}
            tabIndex={-1}
            className="text-xl font-semibold text-foreground outline-none"
          >
            <T>{titles.h}</T>
          </h2>
          <p className="mt-1 text-sm text-qcm-muted dark:text-foreground/70"><T>{titles.p}</T></p>
        </div>

        {step === 0 && (
          <ChoiceGroup
            legend="Discipline"
            name="discipline"
            options={disciplineOptions}
            value={disciplineId}
            onChange={pickDiscipline}
            emptyText="No disciplines are available yet. Please contact support."
          />
        )}
        {step === 1 && (
          <ChoiceGroup
            legend="University"
            name="university"
            options={universityOptions}
            value={programId}
            onChange={pickProgram}
            emptyText="No universities are available for this discipline yet."
          />
        )}
        {step === 2 && (
          <ChoiceGroup
            legend="Academic year"
            name="year"
            options={yearOptions}
            value={yearId}
            onChange={(id) => {
              setYearId(id);
              setError(null);
            }}
            emptyText="No academic years are available for this university yet."
          />
        )}
        {step === 3 && (
          <dl className="divide-y divide-qcm-line rounded-xl border border-qcm-line bg-card dark:divide-white/10 dark:border-white/10">
            {[
              { label: "Discipline", value: discipline?.name, go: 0 },
              { label: "University", value: program?.universityName, go: 1 },
              { label: "Academic year", value: year?.label, go: 2 },
            ].map((r) => (
              <div key={r.label} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="min-w-0">
                  <dt className="text-xs font-medium uppercase tracking-wide text-qcm-muted dark:text-foreground/60">
                    <T>{r.label}</T>
                  </dt>
                  <dd className="truncate font-semibold text-foreground"><T>{r.value ?? "—"}</T></dd>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(r.go)}
                  className="shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium text-qcm-blue hover:bg-qcm-tintbg focus-visible:outline focus-visible:outline-2 focus-visible:outline-qcm-blue dark:hover:bg-qcm-blue/15"
                >
                  <T>Change</T><span className="sr-only"> <T>{r.label.toLowerCase()}</T></span>
                </button>
              </div>
            ))}
          </dl>
        )}

        {error && (
          <p role="alert" className="rounded-lg bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
            <T>{error}</T>
          </p>
        )}
      </section>

      <div className="flex items-center justify-between gap-3">
        <div>
          {step > 0 ? (
            <button
              type="button"
              onClick={() => setStep(step - 1)}
              disabled={saving}
              className="inline-flex items-center gap-1 rounded-lg px-3 py-2.5 text-sm font-medium text-foreground hover:bg-qcm-tintbg disabled:opacity-60 dark:hover:bg-white/10"
            >
              <ChevronLeft className="size-4" aria-hidden /> <T>Back</T>
            </button>
          ) : (
            mode === "settings" &&
            onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-foreground hover:bg-qcm-tintbg dark:hover:bg-white/10"
              >
                <T>Cancel</T>
              </button>
            )
          )}
        </div>

        {step < 3 ? (
          <button
            type="button"
            onClick={() => setStep(step + 1)}
            disabled={!canNext}
            className="inline-flex items-center gap-1 rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <T>Next </T><ChevronRight className="size-4" aria-hidden />
          </button>
        ) : (
          <button
            type="button"
            onClick={confirm}
            disabled={saving || !programId || !yearId}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Check className="size-4" aria-hidden />
            )}
            {saving ? <T>{"Saving…"}</T> : mode === "onboarding" ? <T>{"Confirm and continue"}</T> : <T>{"Save changes"}</T>}
          </button>
        )}
      </div>
    </div>
  );
}
