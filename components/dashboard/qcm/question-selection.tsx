"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";
import { EASE } from "@/components/shared/motion";
import {
  estimateMinutes,
  formatDuration,
  questionsAvailable,
  quickSelectUnits,
  specialties,
} from "@/lib/qcm-data";

import { T } from "@/components/i18n/lang-provider";
/** Teal-on / blue-off toggle matching the Figma states (frames 75:2628 / 77:178). */
function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-qcm-blue focus-visible:ring-offset-2",
        checked ? "bg-[#4FDBC8]" : "bg-[#D3E4FE] dark:bg-white/20"
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 size-5 rounded-full border border-[#D1D5DB] bg-white transition-all dark:bg-card",
          checked ? "left-[22px]" : "left-0.5"
        )}
      />
    </button>
  );
}

/** A lesson row — checked rows get the teal highlight (frame 77:364). */
function LessonRow({
  name,
  checked,
  onToggle,
}: {
  name: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={onToggle}
      className={cn(
        "flex h-[35px] w-full items-center gap-3 rounded-md border px-2 text-left transition-colors",
        checked
          ? "border-transparent bg-[#4FDBC8] text-qcm-ink"
          : "border-black/30 bg-card text-foreground hover:bg-qcm-tintbg dark:border-white/20 dark:hover:bg-white/5"
      )}
    >
      <span className="flex size-[19px] shrink-0 items-center justify-center rounded-[2px] border border-black/30 bg-white dark:bg-card">
        {checked && (
          <Check className="size-3.5 text-qcm-ink dark:text-foreground" strokeWidth={3} aria-hidden />
        )}
      </span>
      <span className="text-base"><T>{name}</T></span>
    </button>
  );
}

export function QuestionSelection({
  selected,
  onToggle,
  selectedLessons,
  onToggleLesson,
  activeUnit,
  onUnitChange,
}: {
  selected: Set<string>;
  onToggle: (id: string) => void;
  selectedLessons: Set<string>;
  onToggleLesson: (id: string) => void;
  activeUnit: string;
  onUnitChange: (id: string) => void;
}) {
  const reduce = useReducedMotion();

  const selectedVolume = specialties
    .flatMap((s) => s.lessons)
    .filter((l) => selectedLessons.has(l.id))
    .reduce((sum, l) => sum + l.questions, 0);

  const fillPct = Math.min(
    100,
    Math.round((selectedVolume / questionsAvailable) * 100)
  );

  return (
    <div className="font-inter">
      {/* Section intro */}
      <div className="flex flex-col items-center gap-2 text-center">
        <h1 className="text-base text-qcm-ink dark:text-foreground">
          <T>Define Your Focus</T>
        </h1>
        <p className="max-w-[672px] text-base text-qcm-muted dark:text-foreground/70">
          <T>Select the medical specialties and specific sub-topics you wish to
          include in this session.</T>
        </p>
      </div>

      {/* Layout grid */}
      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,9fr)]">
        {/* Sidebar */}
        <div className="flex flex-col gap-4 lg:self-start">
          <div className="rounded-xl border border-qcm-line bg-card p-[17px] drop-shadow-[0px_1px_1px_rgba(0,0,0,0.05)] dark:border-white/10">
            <p className="text-base uppercase tracking-wider text-qcm-muted dark:text-foreground/70">
              <T>Quick Select</T>
            </p>
            <div className="mt-4 flex flex-col gap-2">
              {quickSelectUnits.map((u) => {
                const active = activeUnit === u.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => onUnitChange(u.id)}
                    className={cn(
                      "flex items-center justify-between rounded-lg px-4 py-2 text-base transition-colors",
                      active
                        ? "bg-qcm-step font-bold text-qcm-blue dark:bg-qcm-blue/15"
                        : "text-qcm-ink hover:bg-qcm-tintbg dark:text-foreground dark:hover:bg-white/5"
                    )}
                  >
                    <T>{u.label}</T>
                    <ChevronRight
                      className={cn(
                        "size-4",
                        active ? "text-qcm-blue" : "text-qcm-muted dark:text-muted-foreground"
                      )}
                      aria-hidden
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-qcm-line bg-card p-[17px] shadow-[0px_1px_2px_0px_rgba(0,0,0,0.05)] dark:border-white/10">
            <p className="text-base uppercase tracking-wider text-qcm-muted dark:text-foreground/70">
              <T>Session Stats</T>
            </p>
            <div className="mt-3 flex items-baseline justify-between text-base">
              <span className="text-qcm-ink dark:text-foreground">
                <T>Questions Available</T>
              </span>
              <span className="font-bold text-foreground">
                <T>{questionsAvailable.toLocaleString()}</T>
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-tint dark:bg-white/10">
              <div
                className="h-full rounded-full bg-qcm-blue transition-all"
                style={{ width: `${fillPct}%` }}
              />
            </div>
            <p className="mt-3 text-base text-qcm-muted dark:text-foreground/70">
              <T>Estimated session time:</T>{" "}
              <span className="font-semibold text-foreground">
                <T>{formatDuration(estimateMinutes(selectedVolume))}</T>
              </span>
            </p>
          </div>
        </div>

        {/* Specialty grid — expanded cards span both columns (frame 77:17) */}
        <div className="grid gap-4 sm:grid-cols-2">
          {specialties.map((s) => {
            const Icon = s.icon;
            const isOn = selected.has(s.id);
            return (
              <div
                key={s.id}
                className={cn(
                  "rounded-xl border border-qcm-line bg-card drop-shadow-[0px_1px_1px_rgba(0,0,0,0.05)] dark:border-white/10",
                  isOn && "sm:col-span-2"
                )}
              >
                {/* Header */}
                <div className="flex items-start justify-between px-6 py-6">
                  <div className="flex items-center gap-4">
                    <span
                      className="flex size-12 items-center justify-center rounded-xl text-qcm-ink dark:text-foreground"
                      style={{ backgroundColor: s.iconBg }}
                    >
                      <Icon className="size-5" strokeWidth={1.75} aria-hidden />
                    </span>
                    <div>
                      <p className="text-base text-foreground"><T>{s.name}</T></p>
                      <p className="text-base text-qcm-muted dark:text-foreground/70">
                        <T>{s.questions.toLocaleString()}</T> <T>Questions</T>
                      </p>
                    </div>
                  </div>
                  <Toggle
                    checked={isOn}
                    onChange={() => onToggle(s.id)}
                    label={`Include ${s.name}`}
                  />
                </div>

                {/* Expanded lesson list */}
                <AnimatePresence initial={false}>
                  {isOn && (
                    <motion.div
                      initial={reduce ? false : { height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.3, ease: EASE }}
                      className="overflow-hidden"
                    >
                      <div className="flex flex-col gap-3 px-6 pb-6">
                        {s.lessons.map((l) => (
                          <LessonRow
                            key={l.id}
                            name={l.name}
                            checked={selectedLessons.has(l.id)}
                            onToggle={() => onToggleLesson(l.id)}
                          />
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
