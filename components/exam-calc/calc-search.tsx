"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Calculator, Search } from "lucide-react";

import type { CalcCard } from "@/lib/exam-calc-db";
import { useT } from "@/components/i18n/lang-provider";

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Search box + the list of exams. */
export function CalcSearch({ calcs }: { calcs: CalcCard[] }) {
  const t = useT();
  const [q, setQ] = useState("");
  const [year, setYear] = useState<string>("");
  const years = useMemo(() => Array.from(new Set(calcs.map((c) => c.study_year).filter(Boolean) as string[])).sort(), [calcs]);
  const shown = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean);
    return calcs.filter((c) => {
      if (year && c.study_year !== year) return false;
      const hay = norm([c.title, c.university, c.study_year, c.module, c.exam_year, c.session].filter(Boolean).join(" "));
      return words.every((w) => hay.includes(w));
    });
  }, [calcs, q, year]);

  return (
    <div>
      <label className="relative block">
        <span className="sr-only">{t("Search for your exam")}</span>
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-qcm-muted" aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("Search for your exam (module, university, year…)")}
          className="h-14 w-full rounded-2xl border border-qcm-line bg-card pl-12 pr-4 text-base text-foreground shadow-sm outline-none focus:border-qcm-blue dark:border-white/15"
          data-testid="calc-search"
          autoFocus
        />
      </label>
      {years.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {["", ...years].map((y) => (
            <button
              key={y || "all"}
              type="button"
              onClick={() => setYear(y)}
              className={`rounded-full border px-3 py-1 text-sm font-medium ${year === y ? "border-qcm-blue bg-qcm-blue text-white" : "border-qcm-line text-foreground dark:border-white/15"}`}
            >
              {y || t("All")}
            </button>
          ))}
        </div>
      )}

      {shown.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-qcm-line p-10 text-center dark:border-white/15" data-testid="calc-empty">
          <Calculator className="mx-auto size-10 text-qcm-muted" aria-hidden />
          <p className="mt-3 font-medium text-foreground">{calcs.length ? t("No exam matches your search.") : t("No exams yet. Come back soon!")}</p>
        </div>
      ) : (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {shown.map((c) => (
            <li key={c.id}>
              <div className="flex h-full flex-col rounded-2xl border border-qcm-line bg-card p-5 dark:border-white/10" data-testid="calc-card">
                <p className="text-lg font-bold text-foreground">{c.title}</p>
                <p className="mt-1 text-sm text-qcm-muted">
                  {[c.university, c.study_year, c.module, c.exam_year].filter(Boolean).join(" · ")}
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5 text-xs font-semibold">
                  <span className="rounded bg-qcm-blue/10 px-2 py-0.5 text-qcm-blue">{c.kind === "mcq" ? t("MCQ") : t("SCQ")}</span>
                  <span className="rounded bg-black/5 px-2 py-0.5 text-foreground dark:bg-white/10">{t("{n} questions", { n: c.questions })}</span>
                  {c.session === "rattrapage" && <span className="rounded bg-amber-500/15 px-2 py-0.5 text-amber-700 dark:text-amber-300">{t("Rattrapage")}</span>}
                </div>
                <Link
                  href={`/exam-calculator/${c.slug}`}
                  className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-qcm-blue px-4 py-2.5 text-sm font-semibold text-white"
                  data-testid="calc-open"
                >
                  <Calculator className="size-4" aria-hidden /> {t("Calculate now")}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
