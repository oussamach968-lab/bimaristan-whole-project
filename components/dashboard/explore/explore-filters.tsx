"use client";

import { Search, SlidersHorizontal } from "lucide-react";

import { cn } from "@/lib/utils";
import { specialtyChips, viewTypes } from "@/lib/explore-data";

import { T, useT } from "@/components/i18n/lang-provider";
const BOOK_KIND_CHIPS = [
  { key: "all", label: "All types" },
  { key: "resume", label: "Summary" },
  { key: "reorganization", label: "Reorganization" },
  { key: "mcq", label: "MCQ book" },
  { key: "others", label: "Others (doctors)" },
];

export function ExploreFilters({
  query,
  onQuery,
  view,
  onView,
  specialty,
  onSpecialty,
  bookKind = "all",
  onBookKind,
}: {
  query: string;
  onQuery: (v: string) => void;
  view: string;
  onView: (v: (typeof viewTypes)[number]) => void;
  specialty: string;
  onSpecialty: (v: string) => void;
  bookKind?: string;
  onBookKind?: (v: string) => void;
}) {
  const tUi = useT();
  return (
    <div className="sticky top-[55px] z-10 -mx-4 border-b border-qcm-line bg-surface/95 px-4 py-4 backdrop-blur-sm sm:-mx-6 sm:px-6 lg:-mx-[57px] lg:px-[57px] dark:border-white/10 dark:bg-background/95">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          {/* Search */}
          <div className="relative w-full sm:max-w-[460px]">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-qcm-muted dark:text-muted-foreground"
              aria-hidden
            />
            <input
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              placeholder={tUi("Search for courses, bundles, or instructors...")}
              className="h-12 w-full rounded-lg border border-qcm-line bg-card pl-12 pr-4 text-base text-foreground placeholder:text-[#6b7280] focus-visible:border-qcm-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-qcm-blue/30 dark:border-white/10"
            />
          </div>

          {/* View type toggle */}
          <div className="no-scrollbar flex max-w-full shrink-0 items-center gap-1 overflow-x-auto rounded-lg border border-qcm-line bg-qcm-tintbg p-[5px] dark:border-white/10 dark:bg-white/5">
            {viewTypes.map((v) => {
              const active = view === v;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => onView(v)}
                  data-testid={`view-${v.replace(/\s+/g, "-").toLowerCase()}`}
                  className={cn(
                    "shrink-0 whitespace-nowrap rounded-md px-3 py-1 text-sm font-medium tracking-wide transition-colors sm:px-4",
                    active
                      ? "bg-card text-qcm-blue shadow-[0px_1px_1px_rgba(0,0,0,0.05)] dark:bg-white/10"
                      : "text-qcm-muted hover:text-qcm-ink dark:text-foreground/70"
                  )}
                >
                  <T>{v}</T>
                </button>
              );
            })}
          </div>
        </div>

        {/* Ebook types */}
        {view === "Ebooks" && onBookKind && (
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1" data-testid="book-kinds">
            {BOOK_KIND_CHIPS.map((k) => (
              <button
                key={k.key}
                type="button"
                onClick={() => onBookKind(k.key)}
                aria-pressed={bookKind === k.key}
                data-testid={`book-kind-${k.key}`}
                className={cn(
                  "shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
                  bookKind === k.key ? "bg-[#7a3b1d] text-[#f6e7c8]" : "border border-qcm-line bg-card text-qcm-muted hover:text-qcm-ink dark:border-white/10 dark:text-foreground/70"
                )}
              >
                <T>{k.label}</T>
              </button>
            ))}
          </div>
        )}

        {/* Specialty chips */}
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
          <SlidersHorizontal
            className="size-[18px] shrink-0 text-qcm-muted dark:text-muted-foreground"
            aria-hidden
          />
          {specialtyChips.map((chip) => {
            const active = specialty === chip;
            return (
              <button
                key={chip}
                type="button"
                onClick={() => onSpecialty(chip)}
                className={cn(
                  "shrink-0 rounded-full px-4 py-1.5 text-sm font-medium tracking-wide transition-colors",
                  active
                    ? "bg-qcm-blue text-white"
                    : "border border-qcm-line bg-card text-qcm-muted hover:border-qcm-blue/40 hover:text-qcm-ink dark:border-white/10 dark:text-foreground/70"
                )}
              >
                <T>{chip}</T>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
