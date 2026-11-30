"use client";

import { useEffect, useState, useTransition } from "react";
import { Loader2, Plus } from "lucide-react";

import { catalogChildren, type CatalogKind } from "@/app/(app)/dashboard/admin/exams/actions";
import type { CatalogItem } from "@/lib/exam-types";

const select =
  "h-10 w-full rounded-btn border border-qcm-line bg-card px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50 dark:border-white/15 dark:text-foreground";
const smallBtn =
  "inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-btn bg-primary px-3 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50";

type Level = { kind: CatalogKind; label: string; items: CatalogItem[]; value: string };

const CHAIN: { kind: CatalogKind; label: string }[] = [
  { kind: "faculty", label: "Faculty" },
  { kind: "year", label: "Year" },
  { kind: "unit", label: "Unit" },
  { kind: "module", label: "Module" },
  { kind: "lesson", label: "Lesson" },
];

/**
 * Walks the question bank (faculty → year → unit → module → lesson) so an admin
 * can pick questions, or — in "modules" mode — whole modules for a random draw.
 */
export function CatalogBrowser({
  mode,
  onAddQuestions,
  onAddModules,
}: {
  mode: "questions" | "modules";
  onAddQuestions?: (items: { id: string; text: string; usable: boolean }[]) => void;
  onAddModules?: (items: { id: string; title: string; activeQuestions: number }[]) => void;
}) {
  const depth = mode === "modules" ? 4 : 5; // how many selects to show
  const chain = CHAIN.slice(0, depth);
  const [levels, setLevels] = useState<Level[]>([]);
  const [questions, setQuestions] = useState<CatalogItem[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [, start] = useTransition();

  async function load(kind: CatalogKind, parent: string | null): Promise<CatalogItem[] | null> {
    setLoading(true);
    setError(null);
    try {
      const r = await catalogChildren(kind, parent);
      if (!r.ok) {
        setError(r.error);
        return null;
      }
      return r.items;
    } catch {
      setError("Couldn't load the question bank. Check your connection.");
      return null;
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    start(async () => {
      const items = await load("faculty", null);
      if (items) setLevels([{ ...CHAIN[0], items, value: "" }]);
    });
  }, []);

  async function choose(levelIndex: number, value: string) {
    const next = levels.slice(0, levelIndex + 1).map((l, i) => (i === levelIndex ? { ...l, value } : l));
    setLevels(next);
    setQuestions(null);
    setPicked(new Set());
    if (!value) return;
    const childKind = CHAIN[levelIndex + 1]?.kind;
    if (levelIndex + 1 >= depth || !childKind) return;
    const items = await load(childKind, value);
    if (!items) return;
    setLevels([...next, { ...CHAIN[levelIndex + 1], items, value: "" }]);
    // in questions mode, picking a lesson lists its questions
  }

  async function chooseLesson(value: string) {
    await choose(levels.length - 1, value);
    if (mode === "questions" && value) {
      const items = await load("question", value);
      if (items) setQuestions(items);
    }
  }

  const last = levels[levels.length - 1];
  const moduleLevel = mode === "modules" ? levels[3] : undefined;

  return (
    <div className="space-y-3 rounded-card border border-dashed border-qcm-line p-4 dark:border-white/15">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {levels.map((lv, i) => {
          const isLessonLevel = mode === "questions" && lv.kind === "lesson";
          const hideSelect = mode === "modules" && lv.kind === "module";
          if (hideSelect) return null;
          return (
            <label key={lv.kind} className="block text-sm">
              <span className="mb-1 block text-qcm-muted dark:text-muted-foreground">{lv.label}</span>
              <select
                className={select}
                value={lv.value}
                onChange={(e) => (isLessonLevel ? void chooseLesson(e.target.value) : void choose(i, e.target.value))}
              >
                <option value="">Choose…</option>
                {lv.items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.label}
                    {it.count != null ? ` (${it.count})` : ""}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
        {levels.length === 0 && !error ? (
          <p className="inline-flex items-center gap-2 text-sm text-qcm-muted dark:text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Loading the question bank…
          </p>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="text-sm text-qcm-danger">
          {error}
        </p>
      ) : null}
      {loading && levels.length > 0 ? (
        <p className="inline-flex items-center gap-2 text-xs text-qcm-muted dark:text-muted-foreground">
          <Loader2 className="size-3 animate-spin" aria-hidden /> Loading…
        </p>
      ) : null}

      {/* ---- modules mode: modules of the chosen unit ---- */}
      {mode === "modules" && moduleLevel ? (
        <ul className="divide-y divide-qcm-line/60 rounded-card border border-qcm-line dark:divide-white/10 dark:border-white/15">
          {moduleLevel.items.length === 0 ? (
            <li className="p-3 text-sm text-qcm-muted dark:text-muted-foreground">No modules in this unit.</li>
          ) : (
            moduleLevel.items.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                <span className="min-w-0 text-ink dark:text-foreground">
                  {m.label} <span className="text-qcm-muted dark:text-muted-foreground">· {m.count ?? 0} questions</span>
                </span>
                <button
                  type="button"
                  className={smallBtn}
                  onClick={() => onAddModules?.([{ id: m.id, title: m.label, activeQuestions: m.count ?? 0 }])}
                >
                  <Plus className="size-4" aria-hidden /> Add
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}

      {/* ---- questions mode: questions of the chosen lesson ---- */}
      {mode === "questions" && questions ? (
        questions.length === 0 ? (
          <p className="text-sm text-qcm-muted dark:text-muted-foreground">No active questions in this lesson.</p>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className={smallBtn}
                disabled={picked.size === 0}
                onClick={() => {
                  onAddQuestions?.(questions.filter((q) => picked.has(q.id)).map((q) => ({ id: q.id, text: q.label, usable: q.usable === true })));
                  setPicked(new Set());
                }}
              >
                <Plus className="size-4" aria-hidden /> Add selected ({picked.size})
              </button>
              <button
                type="button"
                className="h-9 rounded-btn border border-qcm-line px-3 text-sm text-ink hover:bg-tint dark:border-white/15 dark:text-foreground"
                onClick={() => setPicked(picked.size === questions.length ? new Set() : new Set(questions.map((q) => q.id)))}
              >
                {picked.size === questions.length ? "Clear" : `Select all ${questions.length}`}
              </button>
            </div>
            <ul className="max-h-72 divide-y divide-qcm-line/60 overflow-auto rounded-card border border-qcm-line dark:divide-white/10 dark:border-white/15">
              {questions.map((q) => (
                <li key={q.id}>
                  <label className="flex cursor-pointer items-start gap-3 p-3 text-sm hover:bg-tint/50">
                    <input
                      type="checkbox"
                      className="mt-1 size-4 accent-[#2563EB]"
                      checked={picked.has(q.id)}
                      onChange={(e) => {
                        const n = new Set(picked);
                        if (e.target.checked) n.add(q.id);
                        else n.delete(q.id);
                        setPicked(n);
                      }}
                    />
                    <span className="min-w-0 flex-1 text-ink dark:text-foreground">
                      {q.label || "(empty question)"}
                      {q.usable === false ? (
                        <span className="ml-2 rounded-full bg-qcm-danger/10 px-2 py-0.5 text-xs text-qcm-danger">
                          needs 2+ options and a right answer
                        </span>
                      ) : null}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )
      ) : null}
      {mode === "questions" && !questions && last?.kind === "lesson" ? (
        <p className="text-sm text-qcm-muted dark:text-muted-foreground">Choose a lesson to list its questions.</p>
      ) : null}
    </div>
  );
}
