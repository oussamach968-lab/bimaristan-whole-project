"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";

import type { ActionResult } from "./actions";

/** Inline "add" form with a single title (+ optional year) field. */
export function QuickAddForm({
  label,
  placeholder,
  withYear,
  action,
}: {
  label: string;
  placeholder: string;
  withYear?: boolean;
  action: (formData: FormData) => Promise<ActionResult>;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      action={(formData) =>
        startTransition(async () => {
          setError(null);
          const res = await action(formData);
          if (!res.ok) setError(res.error);
          else (document.getElementById("qa-title") as HTMLInputElement | null)?.form?.reset();
        })
      }
      className="rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10"
    >
      <p className="text-sm font-semibold text-foreground">{label}</p>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row">
        <input
          id="qa-title"
          name="title"
          placeholder={placeholder}
          className="h-11 min-w-0 flex-1 rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground outline-none focus:border-qcm-blue dark:border-white/15"
        />
        {withYear && (
          <input
            name="study_year"
            type="number"
            min={1}
            max={7}
            placeholder="Year"
            className="h-11 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground outline-none focus:border-qcm-blue sm:w-24 dark:border-white/15"
          />
        )}
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-qcm-blue px-5 text-sm font-medium text-white hover:bg-qcm-blue/90 disabled:opacity-60"
        >
          <Plus className="size-4" /> {pending ? "Adding…" : "Add"}
        </button>
      </div>
      {error && <p className="mt-2 text-sm font-medium text-destructive">{error}</p>}
    </form>
  );
}

/** A list of drill-down rows linking to the next level. */
export function DrillList({
  items,
  emptyText,
}: {
  items: { id: string; href: string; title: string; meta: string; inactive?: boolean }[];
  emptyText: string;
}) {
  if (items.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-qcm-line p-8 text-center text-sm text-qcm-muted dark:border-white/15 dark:text-muted-foreground">
        {emptyText}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {items.map((it) => (
        <Link
          key={it.id}
          href={it.href}
          className="flex items-center justify-between rounded-xl border border-qcm-line bg-card p-4 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <div>
            <p className="font-medium text-foreground">
              {it.title}
              {it.inactive && (
                <span className="ml-2 rounded bg-black/5 px-2 py-0.5 text-xs text-qcm-muted dark:bg-white/10 dark:text-muted-foreground">
                  inactive
                </span>
              )}
            </p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">{it.meta}</p>
          </div>
          <ChevronRight className="size-5 text-qcm-muted dark:text-muted-foreground" />
        </Link>
      ))}
    </div>
  );
}

/** Breadcrumb for the drill-down path. */
export function Crumbs({ trail }: { trail: { label: string; href?: string }[] }) {
  return (
    <nav className="mb-6 flex flex-wrap items-center gap-1 text-sm text-qcm-muted dark:text-muted-foreground">
      {trail.map((c, i) => (
        <span key={i} className="flex items-center gap-1">
          {c.href ? (
            <Link href={c.href} className="hover:text-qcm-blue">
              {c.label}
            </Link>
          ) : (
            <span className="font-medium text-foreground">{c.label}</span>
          )}
          {i < trail.length - 1 && <ChevronRight className="size-3.5" />}
        </span>
      ))}
    </nav>
  );
}
