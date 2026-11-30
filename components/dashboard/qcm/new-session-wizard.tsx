"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  BookOpen,
  ChevronRight,
  Eye,
  Hash,
  Settings2,
  Shuffle,
  Zap,
} from "lucide-react";

import { cn } from "@/lib/utils";
import {
  sessionModes,
  type QuestionOrder,
  type SessionMode,
  type SessionLang,
} from "@/lib/qcm-data";
import type { WizardUnit } from "@/lib/qcm-wizard-loader";

import { T, useT } from "@/components/i18n/lang-provider";
/**
 * New Session wizard — faithful to Figma frames:
 *  Step 1  75:2269  Basic Configuration
 *  Step 2  75:2628 / 77:17  Question Selection (units + specialties + lessons)
 *  Step 3  75:2682  Final Review
 * Inter font throughout. Reads REAL units/specialties/lessons.
 */
type SessionKind = "both" | "regular" | "rattrapage";

export function NewSessionWizard({
  units: allUnits,
  examYears = null,
}: {
  units: WizardUnit[];
  /** Exam years found in the bank (newest first). null = the filter is not available yet. */
  examYears?: string[] | null;
}) {
  const router = useRouter();

  const [step, setStep] = useState(0); // 0,1,2
  const [name, setName] = useState("");
  const [mode, setMode] = useState<SessionMode>("exam");
  const [order, setOrder] = useState<QuestionOrder>("regular");
  const [lang, setLang] = useState<SessionLang>("auto");
  const [activeUnit, setActiveUnit] = useState(allUnits[0]?.id ?? "");
  const [openSpecialty, setOpenSpecialty] = useState<string | null>(null);
  const [lessons, setLessons] = useState<Set<string>>(new Set());

  // ---- Exam years / ordinary vs rattrapage -----------------------------
  const [years, setYears] = useState<Set<string>>(new Set());
  const [kind, setKind] = useState<SessionKind>("both");
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [filterBusy, setFilterBusy] = useState(false);
  const [filterError, setFilterError] = useState(false);
  const reqId = useRef(0);
  const filterActive = years.size > 0 || kind !== "both";
  const pickedYears = (examYears ?? []).filter((y) => years.has(y));
  const yearsKey = pickedYears.join(",");

  useEffect(() => {
    if (!filterActive) {
      setCounts(null);
      setFilterBusy(false);
      return;
    }
    const id = ++reqId.current;
    setFilterBusy(true);
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      const qs = new URLSearchParams();
      if (yearsKey) qs.set("years", yearsKey);
      if (kind !== "both") qs.set("stype", kind);
      fetch(`/api/qcm/lesson-counts?${qs.toString()}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error("bad"))))
        .then((j: { counts?: Record<string, number> }) => {
          if (id !== reqId.current) return;
          setCounts(j.counts ?? {});
          setFilterError(false);
        })
        .catch((e: unknown) => {
          if ((e as { name?: string })?.name === "AbortError" || id !== reqId.current) return;
          // Could not apply the filter: go back to "everything" rather than show wrong numbers.
          setFilterError(true);
          setYears(new Set());
          setKind("both");
          setCounts(null);
        })
        .finally(() => {
          if (id === reqId.current) setFilterBusy(false);
        });
    }, 120);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [filterActive, yearsKey, kind]);

  // The same tree, with every question count recalculated for the chosen filter.
  const units = useMemo<WizardUnit[]>(() => {
    if (!counts) return allUnits;
    return allUnits.map((u) => ({
      ...u,
      specialties: u.specialties.map((sp) => {
        const lessons = sp.lessons.map((l) => ({ ...l, questionCount: counts[l.id] ?? 0 }));
        return { ...sp, lessons, questionCount: lessons.reduce((n, l) => n + l.questionCount, 0) };
      }),
    }));
  }, [allUnits, counts]);

  function toggleYear(y: string) {
    setYears((prev) => {
      const next = new Set(prev);
      next.has(y) ? next.delete(y) : next.add(y);
      return next;
    });
  }

  const filterSummary = filterActive
    ? [
        pickedYears.length ? `Years: ${pickedYears.join(", ")}` : null,
        kind === "regular" ? "Ordinary only" : kind === "rattrapage" ? "Rattrapage only" : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : null;

  const allSpecialties = units.flatMap((u) => u.specialties);

  const selectedVolume = useMemo(() => {
    let total = 0;
    for (const s of allSpecialties)
      for (const l of s.lessons) if (lessons.has(l.id)) total += l.questionCount;
    return total;
  }, [lessons, allSpecialties]);

  const pickedLessonNames = useMemo(() => {
    const names: string[] = [];
    for (const s of allSpecialties)
      for (const l of s.lessons) if (lessons.has(l.id)) names.push(l.title);
    return names;
  }, [lessons, allSpecialties]);

  function toggleLesson(id: string) {
    setLessons((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  return (
    <div className="font-inter">
      {/* Step indicator (steps 1 & 2 only; step 3 has its own left rail) */}
      {step < 2 && <StepIndicator current={step} />}

      {step === 0 && (
        <ConfigStep
          name={name}
          setName={setName}
          mode={mode}
          lang={lang}
          setLang={setLang}
          setMode={setMode}
          order={order}
          setOrder={setOrder}
          onNext={() => setStep(1)}
        />
      )}

      {step === 1 && (
        <SelectionStep
          units={units}
          activeUnit={activeUnit}
          setActiveUnit={setActiveUnit}
          openSpecialty={openSpecialty}
          setOpenSpecialty={setOpenSpecialty}
          lessons={lessons}
          toggleLesson={toggleLesson}
          selectedVolume={selectedVolume}
          filterActive={filterActive}
          nextDisabled={filterBusy}
          filterBar={
            examYears !== null ? (
              <FilterBar
                examYears={examYears}
                years={years}
                toggleYear={toggleYear}
                clearYears={() => setYears(new Set())}
                kind={kind}
                setKind={setKind}
                busy={filterBusy}
                error={filterError}
              />
            ) : null
          }
          onBack={() => setStep(0)}
          onNext={() => setStep(2)}
        />
      )}

      {step === 2 && (
        <ReviewStep
          order={order}
          mode={mode}
          lang={lang}
          pickedLessonNames={pickedLessonNames}
          selectedVolume={selectedVolume}
          filterSummary={filterSummary}
          onBack={() => setStep(1)}
          onLaunch={() => {
            const ids = Array.from(lessons);
            const f =
              (yearsKey ? `&years=${encodeURIComponent(yearsKey)}` : "") + (kind !== "both" ? `&stype=${kind}` : "");
            const qs = ids.length
              ? `?lessons=${ids.join(",")}&mode=${mode}&order=${order}&lang=${lang}${f}`
              : `?mode=${mode}&order=${order}&lang=${lang}`;
            router.push(`/dashboard/qcm/session${qs}`);
          }}
        />
      )}
    </div>
  );
}

/* ----------------------------- Step indicator ----------------------------- */

function StepIndicator({ current }: { current: number }) {
  const steps = ["Configuration", "Question Selection", "Summary"];
  return (
    <div className="mx-auto flex max-w-[760px] items-center justify-between">
      {steps.map((label, i) => (
        <div key={label} className="flex flex-1 items-center last:flex-none">
          <div className="flex flex-col items-center">
            <div
              className={cn(
                "flex size-10 items-center justify-center rounded-full text-base font-bold",
                i === current
                  ? "bg-qcm-blue text-white shadow-[0px_0px_0px_2px_#fff,0px_0px_0px_4px_#0051d5]"
                  : "bg-qcm-step text-qcm-muted dark:text-muted-foreground dark:bg-white/10"
              )}
            >
              {i + 1}
            </div>
            <span
              className={cn(
                "mt-2 text-center text-[11px] font-semibold sm:text-xs",
                i === current ? "text-qcm-blue" : "text-qcm-muted dark:text-muted-foreground"
              )}
            >
              <T>{label}</T>
            </span>
          </div>
          {i < steps.length - 1 && (
            <div className="mx-2 h-0.5 flex-1 bg-qcm-line" />
          )}
        </div>
      ))}
    </div>
  );
}

/* ------------------------------- Step 1: Config --------------------------- */

function ConfigStep(props: {
  name: string;
  setName: (v: string) => void;
  mode: SessionMode;
  setMode: (m: SessionMode) => void;
  order: QuestionOrder;
  setOrder: (o: QuestionOrder) => void;
  lang: SessionLang;
  setLang: (l: SessionLang) => void;
  onNext: () => void;
}) {
  const tUi = useT();
  const { name, setName, mode, setMode, order, setOrder, lang, setLang, onNext } = props;
  return (
    <div className="mx-auto mt-6 max-w-[760px] rounded-xl border border-qcm-line bg-white p-5 sm:mt-10 sm:p-8 dark:bg-card dark:border-white/15">
      <h1 className="text-2xl font-semibold tracking-tight text-qcm-ink dark:text-foreground sm:text-[32px]">
        <T>Basic Configuration</T>
      </h1>
      <p className="mt-1 text-qcm-muted dark:text-muted-foreground">
        <T>Set up your QCM session parameters to begin your study journey.</T>
      </p>

      {/* Session name */}
      <div className="mt-8">
        <label className="text-sm text-qcm-ink dark:text-foreground"><T>Session Name</T></label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={tUi("e.g., Cardiology Finals Prep")}
          className="mt-2 h-12 w-full rounded-lg border border-qcm-line bg-qcm-softbg px-4 text-base text-qcm-ink outline-none placeholder:text-qcm-muted/60 focus:border-qcm-blue dark:text-foreground dark:bg-white/5 dark:border-white/15"
        />
      </div>

      {/* Session mode */}
      <div className="mt-6">
        <p className="text-sm text-qcm-ink dark:text-foreground"><T>Session Mode</T></p>
        <div className="mt-2 grid gap-4 sm:grid-cols-2">
          {sessionModes.map((m) => {
            const active = mode === m.id;
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                onClick={() => setMode(m.id)}
                className={cn(
                  "flex items-start gap-3 rounded-xl border p-4 text-left transition-colors",
                  active
                    ? "border-qcm-blue bg-qcm-tintbg dark:bg-tint"
                    : "border-qcm-line hover:border-qcm-blue/40 dark:border-white/15"
                )}
              >
                <Icon className="mt-0.5 size-5 text-qcm-ink dark:text-foreground" strokeWidth={1.75} />
                <span>
                  <span className="block font-semibold text-qcm-ink dark:text-foreground"><T>{m.title}</T></span>
                  <span className="mt-0.5 block text-sm text-qcm-muted dark:text-muted-foreground">
                    <T>{m.description}</T>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Order */}
      <div className="mt-6">
        <p className="text-sm text-qcm-ink dark:text-foreground"><T>Order of the Questions</T></p>
        <div className="mt-2 grid grid-cols-2 gap-4">
          {(
            [
              { id: "regular", label: "REGULAR", Icon: Hash },
              { id: "random", label: "RANDOM", Icon: Shuffle },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = order === id;
            return (
              <button
                key={id}
                onClick={() => setOrder(id)}
                className={cn(
                  "flex flex-col items-center gap-2 rounded-xl border py-6 transition-colors",
                  active
                    ? "border-qcm-blue bg-qcm-tintbg dark:bg-tint"
                    : "border-qcm-line hover:border-qcm-blue/40 dark:border-white/15"
                )}
              >
                <Icon className="size-5 text-qcm-ink dark:text-foreground" strokeWidth={1.75} />
                <span className="text-sm font-medium uppercase tracking-wide text-qcm-ink dark:text-foreground">
                  <T>{label}</T>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer */}
      <div className="mt-8 flex justify-end">
        <button
          onClick={onNext}
          className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-qcm-blue px-8 font-medium sm:w-auto sm:px-16 text-white hover:bg-qcm-blue/90"
        >
          <T>Next </T><ArrowRight className="size-4" />
        </button>
      </div>
    </div>
  );
}

/* --------------------------- Step 2: Selection ---------------------------- */

function SelectionStep(props: {
  units: WizardUnit[];
  activeUnit: string;
  setActiveUnit: (u: string) => void;
  openSpecialty: string | null;
  setOpenSpecialty: (id: string | null) => void;
  lessons: Set<string>;
  toggleLesson: (id: string) => void;
  selectedVolume: number;
  filterActive: boolean;
  nextDisabled: boolean;
  filterBar: React.ReactNode;
  onBack: () => void;
  onNext: () => void;
}) {
  const {
    filterActive,
    nextDisabled,
    filterBar,
    units,
    activeUnit,
    setActiveUnit,
    openSpecialty,
    setOpenSpecialty,
    lessons,
    toggleLesson,
    selectedVolume,
    onBack,
    onNext,
  } = props;
  const tUi = useT();

  const currentUnit = units.find((u) => u.id === activeUnit) ?? units[0] ?? null;
  const unitSpecialties = currentUnit?.specialties ?? [];
  const open = unitSpecialties.find((s) => s.id === openSpecialty) ?? null;
  const totalAvailable = units.reduce(
    (sum, u) => sum + u.specialties.reduce((s, sp) => s + sp.questionCount, 0),
    0
  );

  return (
    <>
      <div className="mt-8 flex flex-col items-center text-center">
        <h2 className="text-base text-black dark:text-foreground"><T>Define Your Focus</T></h2>
        <p className="mt-1 max-w-[672px] text-qcm-muted dark:text-muted-foreground">
          <T>Select the medical specialties and specific sub-topics you wish to
          include in this session.</T>
        </p>
      </div>

      {filterBar}

      <div className="mt-8 grid grid-cols-12 gap-6">
        {/* Left sidebar: Quick select + stats */}
        <div className="col-span-12 flex flex-col gap-4 lg:col-span-3">
          <div className="rounded-xl border border-qcm-line bg-white p-[17px] dark:bg-card dark:border-white/15">
            <p className="text-base uppercase tracking-[0.8px] text-qcm-muted dark:text-muted-foreground">
              <T>Quick Select</T>
            </p>
            <div className="mt-4 flex flex-col gap-2">
              {units.length === 0 && (
                <p className="px-1 text-sm text-qcm-muted dark:text-muted-foreground"><T>No units yet.</T></p>
              )}
              {units.map((u) => {
                const active = activeUnit === u.id;
                return (
                  <button
                    key={u.id}
                    onClick={() => {
                      setActiveUnit(u.id);
                      setOpenSpecialty(null);
                    }}
                    className={cn(
                      "flex items-center justify-between rounded-lg px-4 py-2 text-base",
                      active
                        ? "bg-qcm-step font-bold text-qcm-blue dark:bg-white/10"
                        : "text-qcm-ink hover:bg-qcm-softbg dark:text-foreground dark:hover:bg-white/5"
                    )}
                  >
                    <T>{u.title}</T>
                    <ChevronRight className="size-3.5" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-qcm-line bg-white p-[17px] dark:bg-card dark:border-white/15">
            <p className="text-base uppercase tracking-[0.8px] text-qcm-muted dark:text-muted-foreground">
              <T>Session Stats</T>
            </p>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-base text-qcm-ink dark:text-foreground"><T>Questions Available</T></span>
              <span className="text-base font-bold text-black dark:text-foreground">
                <T>{totalAvailable.toLocaleString()}</T>
              </span>
            </div>
            <div className="mt-2 h-2 rounded-full bg-[#e5eeff] dark:bg-white/10" />
            <p className="mt-3 text-base text-qcm-muted dark:text-muted-foreground">
              <T>Estimated session time:</T>{" "}
              <span className="font-semibold text-black dark:text-foreground">
                {Math.round(selectedVolume * 0.75)} <T>mins</T>
              </span>
            </p>
          </div>
        </div>

        {/* Right: specialty grid OR expanded lesson list */}
        <div className="col-span-12 lg:col-span-9">
          {unitSpecialties.length === 0 ? (
            <div className="rounded-xl border border-dashed border-qcm-line bg-white p-10 text-center text-qcm-muted dark:text-muted-foreground dark:bg-card dark:border-white/15">
              <T>No specialties in this unit yet. Add content in Admin → QCM Content.</T>
            </div>
          ) : open ? (
            <div className="rounded-xl border border-qcm-line bg-white p-4 dark:bg-card dark:border-white/15 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-4">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-qcm-tintbg dark:bg-tint">
                    <BookOpen className="size-5 text-qcm-blue" strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0">
                    <p className="break-words text-base text-black dark:text-foreground"><T>{open.title}</T></p>
                    <p className="text-base text-qcm-muted dark:text-muted-foreground">
                      <T>{open.questionCount.toLocaleString()}</T> <T>Questions</T>
                    </p>
                  </div>
                </div>
                <Toggle on onClick={() => setOpenSpecialty(null)} className="shrink-0" />
              </div>

              <div className="mt-6 flex flex-col gap-3">
                {open.lessons.length === 0 && (
                  <p className="text-sm text-qcm-muted dark:text-muted-foreground"><T>No lessons in this specialty yet.</T></p>
                )}
                {open.lessons.map((l) => {
                  const checked = lessons.has(l.id);
                  return (
                    <button
                      key={l.id}
                      onClick={() => toggleLesson(l.id)}
                      disabled={filterActive && l.questionCount === 0 && !checked}
                      className={cn(
                        "flex min-h-[44px] w-full items-start gap-3 rounded-md border px-3 py-2.5 text-left disabled:cursor-not-allowed disabled:opacity-40",
                        checked
                          ? "border-transparent bg-[#4fdbc8]"
                          : "border-black/30 bg-white dark:bg-card"
                      )}
                    >
                      <span
                        className={cn(
                          "mt-px flex size-[19px] shrink-0 items-center justify-center rounded-[2px] border",
                          checked
                            ? "border-black/30 bg-white text-qcm-ink dark:text-foreground dark:bg-card"
                            : "border-black/30 bg-white text-transparent dark:bg-card"
                        )}
                      >
                        <Check className="size-3" strokeWidth={3} />
                      </span>
                      <span className="min-w-0 break-words text-base leading-snug text-black dark:text-foreground">
                        <T>{l.title}</T>{" "}
                        <span className="text-qcm-muted dark:text-muted-foreground">({l.questionCount})</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {unitSpecialties.map((s) => (
                <div
                  key={s.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-qcm-line bg-white px-5 pb-8 pt-5 dark:bg-card dark:border-white/15 sm:px-[25px] sm:pb-[41px] sm:pt-[25px]"
                >
                  <div className="flex min-w-0 items-center gap-4">
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-qcm-tintbg dark:bg-tint">
                      <BookOpen className="size-5 text-qcm-blue" strokeWidth={1.75} />
                    </span>
                    <div className="min-w-0">
                      <p className="break-words text-base text-black dark:text-foreground"><T>{s.title}</T></p>
                      <p className="text-base text-qcm-muted dark:text-muted-foreground">
                        <T>{s.questionCount.toLocaleString()}</T> <T>Questions</T>
                      </p>
                    </div>
                  </div>
                  <Toggle on={false} onClick={() => setOpenSpecialty(s.id)} className="shrink-0" />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Footer: stays at the bottom of the screen while the lessons scroll */}
      <div
        className="sticky bottom-0 z-10 -mx-4 mt-10 flex flex-nowrap items-center justify-between gap-2 border-t border-qcm-line bg-card/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_20px_-12px_rgba(0,0,0,0.25)] backdrop-blur-sm dark:border-white/15 dark:bg-card/95 sm:-mx-6 sm:gap-4 sm:px-6 lg:-mx-[57px] lg:px-[57px]"
        data-testid="wizard-footer"
      >
        <button
          onClick={onBack}
          aria-label={tUi("Back")}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[#76777d] px-3 py-2 text-base text-qcm-ink hover:bg-qcm-softbg dark:text-foreground dark:hover:bg-white/5 dark:border-white/30 sm:px-8"
        >
          <ArrowLeft className="size-4" /> <span className="hidden sm:inline"><T>Back</T></span>
        </button>
        <div className="flex min-w-0 flex-1 items-center justify-end gap-3 sm:flex-none sm:gap-6">
          <div className="min-w-0 text-right">
            <p className="truncate text-xs text-qcm-muted dark:text-muted-foreground sm:text-base"><T>Selected Volume</T></p>
            <p className="text-sm font-bold text-qcm-blue sm:text-base">
              {selectedVolume} <T>Questions</T>
            </p>
          </div>
          <button
            onClick={onNext}
            data-testid="wizard-next"
            disabled={lessons.size === 0 || selectedVolume === 0 || nextDisabled}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-black px-4 py-2.5 text-base text-white hover:bg-black/85 disabled:opacity-40 dark:bg-foreground dark:border-foreground dark:text-background sm:px-16"
          >
            <T>Next Step </T><ArrowRight className="size-4" />
          </button>
        </div>
      </div>
    </>
  );
}


/** Exam years (several allowed) + ordinary / rattrapage / both. */
function FilterBar({
  examYears,
  years,
  toggleYear,
  clearYears,
  kind,
  setKind,
  busy,
  error,
}: {
  examYears: string[];
  years: Set<string>;
  toggleYear: (y: string) => void;
  clearYears: () => void;
  kind: SessionKind;
  setKind: (k: SessionKind) => void;
  busy: boolean;
  error: boolean;
}) {
  const tUi = useT();
  const chip = (active: boolean) =>
    cn(
      "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
      active
        ? "border-black bg-black text-white dark:border-foreground dark:bg-foreground dark:text-background"
        : "border-qcm-line text-qcm-ink hover:bg-qcm-softbg dark:border-white/20 dark:text-foreground dark:hover:bg-white/5"
    );
  const kinds: { id: SessionKind; label: string }[] = [
    { id: "both", label: "Both" },
    { id: "regular", label: "Ordinary" },
    { id: "rattrapage", label: "Rattrapage" },
  ];
  return (
    <div
      data-testid="session-filters"
      className="mt-8 rounded-xl border border-qcm-line bg-white p-4 dark:border-white/15 dark:bg-card sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-base uppercase tracking-[0.8px] text-qcm-muted dark:text-muted-foreground"><T>Past papers</T></p>
        <span className="text-xs text-qcm-muted dark:text-muted-foreground" aria-live="polite">
          {busy ? <T>{"Updating the numbers…"}</T> : error ? <T>{"Couldn’t apply the filter, showing everything."}</T> : ""}
        </span>
      </div>

      {examYears.length > 0 && (
        <div className="mt-3">
          <p className="text-sm font-medium text-qcm-ink dark:text-foreground"><T>Exam year</T></p>
          <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={tUi("Exam years")}>
            <button type="button" onClick={clearYears} aria-pressed={years.size === 0} data-testid="year-all" className={chip(years.size === 0)}>
              <T>All years</T>
            </button>
            {examYears.map((y) => (
              <button
                key={y}
                type="button"
                onClick={() => toggleYear(y)}
                aria-pressed={years.has(y)}
                data-testid={`year-${y}`}
                className={chip(years.has(y))}
              >
                <T>{y}</T>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-4">
        <p className="text-sm font-medium text-qcm-ink dark:text-foreground"><T>Session</T></p>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={tUi("Session type")}>
          {kinds.map((k) => (
            <button key={k.id} type="button" onClick={() => setKind(k.id)} aria-pressed={kind === k.id} data-testid={`kind-${k.id}`} className={chip(kind === k.id)}>
              <T>{k.label}</T>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Toggle({ on, onClick, className }: { on: boolean; onClick: () => void; className?: string }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "relative h-6 w-11 rounded-full transition-colors",
        className,
        on ? "bg-[#4fdbc8]" : "bg-[#d3e4fe] dark:bg-tint"
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 size-5 rounded-full border border-[#d1d5db] bg-white transition-all dark:bg-card",
          on ? "left-[22px]" : "left-0.5"
        )}
      />
    </button>
  );
}

/* --------------------------- Step 3: Final Review ------------------------- */

function ReviewStep(props: {
  order: QuestionOrder;
  mode: SessionMode;
  lang: SessionLang;
  pickedLessonNames: string[];
  selectedVolume: number;
  onBack: () => void;
  onLaunch: () => void;
  filterSummary?: string | null;
}) {
  const { order, mode, pickedLessonNames, selectedVolume, onBack, onLaunch, filterSummary } =
    props;
  const estMinutes = Math.round(selectedVolume * 0.75);
  const h = Math.floor(estMinutes / 60);
  const m = estMinutes % 60;

  return (
    <div className="grid grid-cols-12 gap-6">
      {/* Left rail */}
      <div className="col-span-12 flex flex-col gap-6 lg:col-span-4">
        <button
          onClick={onBack}
          className="flex items-center gap-1 text-sm font-medium text-qcm-blue"
        >
          <ArrowLeft className="size-3" /> <T>Back to Settings</T>
        </button>
        <h1 className="text-4xl font-bold leading-tight tracking-tight text-qcm-ink dark:text-foreground sm:text-[48px]">
          <T>Final </T><span className="text-qcm-blue"><T>Review</T></span>
        </h1>
        <p className="max-w-[384px] text-lg text-qcm-muted dark:text-muted-foreground">
          <T>Almost there, Doctor. Please verify your session parameters before you
          start</T>
        </p>

        <div className="mt-2 flex flex-col gap-4">
          {[
            { label: "Selection", done: true },
            { label: "Configuration", done: true },
            { label: "Final Review", done: false, active: true },
          ].map((s) => (
            <div key={s.label} className="flex items-center gap-4">
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-full",
                  s.active ? "bg-qcm-blue" : "bg-[#316bf3] opacity-60"
                )}
              >
                {s.active ? (
                  <Eye className="size-4 text-white" />
                ) : (
                  <Check className="size-4 text-white" strokeWidth={3} />
                )}
              </span>
              <span
                className={cn(
                  "text-sm font-semibold",
                  s.active ? "text-qcm-blue" : "text-qcm-ink opacity-60 dark:text-foreground"
                )}
              >
                <T>{s.label}</T>
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Right: summary bento */}
      <div className="col-span-12 lg:col-span-8">
        <div className="rounded-xl border border-[rgba(226,232,240,0.8)] bg-white/80 p-4 shadow dark:bg-card/80 sm:p-8 sm:shadow-[0px_10px_15px_-3px_rgba(0,0,0,0.05)] backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold text-qcm-ink dark:text-foreground sm:text-2xl">
              <T>Session Summary</T>
            </h2>
            <span className="rounded-full bg-[rgba(0,32,28,0.1)] px-4 py-1 text-xs font-semibold uppercase tracking-wide text-qcm-teal">
              <T>Ready to start</T>
            </span>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:mt-8 sm:grid-cols-2 sm:gap-6">
            {/* Modules/Lessons */}
            <div className="flex flex-col justify-between rounded-xl border border-[rgba(198,198,205,0.3)] bg-qcm-tintbg p-[17px] dark:bg-tint">
              <p className="text-sm font-medium text-qcm-muted dark:text-muted-foreground">
                <T>Modules / Lessons picked</T>
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {pickedLessonNames.length ? (
                  pickedLessonNames.slice(0, 4).map((n) => (
                    <span
                      key={n}
                      className="max-w-full break-words rounded bg-[#d3e4fe] px-2 py-1 text-sm font-medium text-qcm-ink dark:text-foreground dark:bg-tint"
                    >
                      <T>{n}</T>
                    </span>
                  ))
                ) : (
                  <span className="text-sm text-qcm-muted dark:text-muted-foreground"><T>None selected</T></span>
                )}
              </div>
              <div className="mt-3 flex justify-end">
                <span className="text-xs font-semibold text-qcm-blue">
                  <T>Edit List</T>
                </span>
              </div>
            </div>

            {/* Difficulty & mode */}
            <div className="rounded-xl border border-[rgba(198,198,205,0.3)] bg-qcm-tintbg p-[17px] dark:bg-tint">
              <p className="text-sm font-medium text-qcm-muted dark:text-muted-foreground">
                <T>Difficulty &amp; Mode</T>
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <span className="text-base text-qcm-muted dark:text-muted-foreground"><T>Order</T></span>
                <span className="text-xl font-semibold capitalize text-qcm-blue">
                  <T>{order}</T>
                </span>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <span className="text-base text-qcm-muted dark:text-muted-foreground"><T>Mode</T></span>
                <span className="whitespace-nowrap rounded bg-black px-2 py-1 text-xs font-semibold uppercase text-white dark:bg-foreground dark:border-foreground dark:text-background">
                  <T>{mode}</T> <T>Mode</T>
                </span>
              </div>
              {filterSummary ? (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2" data-testid="review-filter">
                  <span className="text-base text-qcm-muted dark:text-muted-foreground"><T>Papers</T></span>
                  <span className="min-w-0 break-words text-right text-sm font-semibold text-qcm-blue"><T>{filterSummary}</T></span>
                </div>
              ) : null}
            </div>

            {/* Total volume */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-[#1d4fd8] p-5 sm:col-span-2 sm:p-6">
              <div className="flex items-center gap-4 sm:gap-6">
                <Zap className="size-9 shrink-0 text-white sm:size-10" />
                <div>
                  <p className="text-sm font-medium uppercase tracking-wider text-white/90">
                    <T>Total Volume</T>
                  </p>
                  <p className="text-4xl font-bold leading-none tracking-tight text-white sm:text-[48px]">
                    {selectedVolume}{" "}
                    <span className="text-lg font-semibold opacity-80 sm:text-2xl">
                      <T>Questions</T>
                    </span>
                  </p>
                </div>
              </div>
              <div className="sm:text-right">
                <p className="text-sm text-white/90"><T>Estimated time:</T></p>
                <p className="text-xl font-semibold text-white">
                  <T>{h > 0 ? `${h}h ` : ""}</T>
                  {m}m
                </p>
              </div>
            </div>
          </div>

          {/* Footer actions */}
          <div className="mt-8 flex flex-col gap-3 border-t border-qcm-line pt-6 dark:border-white/15 sm:flex-row sm:items-center sm:gap-6 sm:pt-8">
            <button
              onClick={onBack}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-qcm-line px-6 py-4 sm:px-8 text-sm font-medium text-qcm-muted hover:bg-qcm-softbg dark:text-muted-foreground dark:hover:bg-white/5 dark:border-white/15"
            >
              <Settings2 className="size-4" /> <T>Change Parameters</T>
            </button>
            <button
              onClick={onLaunch}
              className="inline-flex h-16 w-full min-w-0 shrink-0 items-center sm:flex-1 justify-center gap-3 rounded-lg bg-black text-xl sm:gap-4 sm:text-2xl font-semibold text-white shadow-[0px_20px_25px_-5px_rgba(0,81,213,0.1)] hover:bg-black/90 dark:bg-foreground dark:border-foreground dark:text-background"
            >
              <T>Launch Session </T><Zap className="size-5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
