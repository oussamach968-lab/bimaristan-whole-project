"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import type { AdminGroup, AdminSeason, AdminSettings } from "@/lib/leaderboard-types";
import { cn } from "@/lib/utils";

import {
  addSeason,
  finalizePeriod,
  saveSettings,
  setGroupEnabled,
  setSeasonActive,
  type FinalizeSummary,
} from "./actions";

const card = "hairline min-w-0 rounded-card border bg-card p-5 shadow-card sm:p-6";
const h = "text-base font-medium text-ink dark:text-foreground sm:text-lg";
const note = "mt-1 text-sm text-qcm-muted dark:text-muted-foreground";
const input =
  "h-10 w-full rounded-btn border border-qcm-line bg-card px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:border-white/15 dark:text-foreground";
const btn =
  "inline-flex h-10 items-center justify-center whitespace-nowrap rounded-btn bg-primary px-4 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60";

function Switch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60",
        checked ? "bg-primary" : "bg-qcm-line dark:bg-white/20"
      )}
    >
      <span
        className={cn(
          "absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform dark:bg-card",
          checked && "translate-x-5"
        )}
      />
    </button>
  );
}

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  function run(fn: () => Promise<{ ok: true } | { ok: false; error: string }>, after?: () => void) {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) setError(r.error);
      else {
        after?.();
        router.refresh();
      }
    });
  }
  return { pending, error, run };
}

/* ------------------------------ settings ------------------------------ */
export function SettingsCard({ settings }: { settings: AdminSettings }) {
  const { pending, error, run } = useAction();
  const [enabled, setEnabled] = useState(settings.enabled);
  const [cross, setCross] = useState(settings.crossUniversityEnabled);

  function save(next: { enabled: boolean; cross: boolean }) {
    run(() => saveSettings({ enabled: next.enabled, crossUniversityEnabled: next.cross }));
  }

  return (
    <section className={card} aria-label="Leaderboard settings">
      <h2 className={h}>Settings</h2>
      <ul className="mt-3 divide-y divide-qcm-line dark:divide-white/10">
        <li className="flex items-center justify-between gap-4 py-3">
          <div className="min-w-0">
            <p className="font-medium text-ink dark:text-foreground">Leaderboard enabled</p>
            <p className={note}>When off, students see a short notice instead of rankings. Points are not lost.</p>
          </div>
          <Switch
            label="Leaderboard enabled"
            checked={enabled}
            disabled={pending}
            onChange={(v) => {
              setEnabled(v);
              save({ enabled: v, cross });
            }}
          />
        </li>
        <li className="flex items-center justify-between gap-4 py-3">
          <div className="min-w-0">
            <p className="font-medium text-ink dark:text-foreground">Rank across universities</p>
            <p className={note}>
              Adds an &quot;All universities&quot; board per discipline and year number (for example Medicine,
              year 3 at Constantine and Sétif together). Years are matched by number, never by name.
            </p>
          </div>
          <Switch
            label="Rank across universities"
            checked={cross}
            disabled={pending}
            onChange={(v) => {
              setCross(v);
              save({ enabled, cross: v });
            }}
          />
        </li>
      </ul>
      {error ? <p role="alert" className="mt-2 text-sm text-qcm-danger">{error}</p> : null}
    </section>
  );
}

/* ------------------------------- seasons ------------------------------ */
export function SeasonsCard({ seasons: serverSeasons }: { seasons: AdminSeason[] }) {
  const { pending, error, run } = useAction();
  // Show the switch change immediately; the server value replaces it after refresh.
  const [seasons, setSeasons] = useState(serverSeasons);
  useEffect(() => setSeasons(serverSeasons), [serverSeasons]);
  const [label, setLabel] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");

  return (
    <section className={card} aria-label="Academic years">
      <h2 className={h}>Academic years</h2>
      <p className={note}>
        The academic-year ranking covers these dates (Algeria time, last day included). Active years
        cannot overlap.
      </p>

      <ul className="mt-3 divide-y divide-qcm-line dark:divide-white/10">
        {seasons.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-4 py-3">
            <div className="min-w-0">
              <p className="font-medium text-ink dark:text-foreground">{s.label}</p>
              <p className="text-sm text-qcm-muted dark:text-muted-foreground">
                {s.startsOn} → {s.endsOn}
              </p>
            </div>
            <Switch
              label={`${s.label} active`}
              checked={s.isActive}
              disabled={pending}
              onChange={(v) => {
                setSeasons((list) => list.map((x) => (x.id === s.id ? { ...x, isActive: v } : x)));
                run(async () => {
                  const r = await setSeasonActive(s.id, v);
                  if (!r.ok) setSeasons(serverSeasons);
                  return r;
                });
              }}
            />
          </li>
        ))}
        {seasons.length === 0 ? (
          <li className="py-3 text-sm text-qcm-muted dark:text-muted-foreground">No academic year yet — add one below.</li>
        ) : null}
      </ul>

      <form
        className="mt-4 grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () => addSeason({ label, startsOn: start, endsOn: end }),
            () => {
              setLabel("");
              setStart("");
              setEnd("");
            }
          );
        }}
      >
        <label className="block text-sm sm:col-span-2">
          <span className="mb-1 block text-qcm-muted dark:text-muted-foreground">Name</span>
          <input className={input} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="2027/2028" maxLength={40} required />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-qcm-muted dark:text-muted-foreground">First day</span>
          <input className={input} type="date" value={start} onChange={(e) => setStart(e.target.value)} required />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-qcm-muted dark:text-muted-foreground">Last day</span>
          <input className={input} type="date" value={end} onChange={(e) => setEnd(e.target.value)} required />
        </label>
        <button type="submit" className={cn(btn, "sm:col-span-2 sm:justify-self-start")} disabled={pending}>
          Add year
        </button>
      </form>
      {error ? <p role="alert" className="mt-2 text-sm text-qcm-danger">{error}</p> : null}
    </section>
  );
}

/* -------------------------------- groups ------------------------------ */
export function GroupsCard({ groups: serverGroups }: { groups: AdminGroup[] }) {
  const { pending, error, run } = useAction();
  const [groups, setGroups] = useState(serverGroups);
  useEffect(() => setGroups(serverGroups), [serverGroups]);
  return (
    <section className={card} aria-label="Eligible groups">
      <h2 className={h}>Eligible groups</h2>
      <p className={note}>
        Each line is one discipline + university + year. Switch a group off to hide its ranking.
        Groups without linked QCM content can&apos;t score, so they stay empty.
      </p>
      <ul className="mt-3 divide-y divide-qcm-line dark:divide-white/10">
        {groups.map((g) => (
          <li key={g.programYearId} className="flex items-center justify-between gap-4 py-2.5">
            <div className="min-w-0">
              <p className="truncate font-medium text-ink dark:text-foreground">{g.label}</p>
              {!g.hasContent ? (
                <p className="text-xs text-amber-700 dark:text-amber-300">No QCM content linked — cannot score yet</p>
              ) : null}
            </div>
            <Switch
              label={`${g.label} ranking`}
              checked={g.enabled}
              disabled={pending}
              onChange={(v) => {
                setGroups((list) =>
                  list.map((x) => (x.programYearId === g.programYearId ? { ...x, enabled: v } : x))
                );
                run(async () => {
                  const r = await setGroupEnabled(g.programYearId, v);
                  if (!r.ok) setGroups(serverGroups);
                  return r;
                });
              }}
            />
          </li>
        ))}
        {groups.length === 0 ? (
          <li className="py-3 text-sm text-qcm-muted dark:text-muted-foreground">No academic groups yet. Add them in the Academic Catalog.</li>
        ) : null}
      </ul>
      {error ? <p role="alert" className="mt-2 text-sm text-qcm-danger">{error}</p> : null}
    </section>
  );
}

/* ------------------------------- finalize ----------------------------- */
export function FinalizeCard({
  seasons,
  currentMonth,
}: {
  seasons: AdminSeason[];
  currentMonth: string; // YYYY-MM (Algiers) — a month must be BEFORE this
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [kind, setKind] = useState<"month" | "year">("month");
  const [month, setMonth] = useState("");
  const [seasonId, setSeasonId] = useState(seasons[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<FinalizeSummary | null>(null);

  const season = seasons.find((s) => s.id === seasonId);
  const refDate = kind === "month" ? (month ? `${month}-15` : "") : season ? season.startsOn : "";

  function submit() {
    setError(null);
    setSummary(null);
    if (!refDate) {
      setError("Choose a period first.");
      return;
    }
    const what = kind === "month" ? `the month ${month}` : `the academic year ${season?.label}`;
    if (!window.confirm(`Finalize ${what}? Results are frozen and cannot be edited or deleted afterwards.`)) return;
    start(async () => {
      const r = await finalizePeriod({ kind, refDate });
      if (!r.ok) setError(r.error);
      else {
        setSummary(r.summary);
        router.refresh();
      }
    });
  }

  return (
    <section className={card} aria-label="Finalize a finished period">
      <h2 className={h}>Finalize a finished period</h2>
      <p className={note}>
        Freezes the top 10 of every group for a month or academic year that has ended, and awards the
        1st / 2nd / 3rd badges. It is manual, it never overwrites an existing result, and it can only be
        done after the period ends. Do it soon after the period ends, because students are grouped by
        their current academic profile.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-[auto_1fr_auto] sm:items-end">
        <label className="block text-sm">
          <span className="mb-1 block text-qcm-muted dark:text-muted-foreground">Period type</span>
          <select className={input} value={kind} onChange={(e) => setKind(e.target.value === "year" ? "year" : "month")}>
            <option value="month">Month</option>
            <option value="year">Academic year</option>
          </select>
        </label>
        {kind === "month" ? (
          <label className="block text-sm">
            <span className="mb-1 block text-qcm-muted dark:text-muted-foreground">Month (must be finished)</span>
            <input className={input} type="month" max={currentMonth} value={month} onChange={(e) => setMonth(e.target.value)} />
          </label>
        ) : (
          <label className="block text-sm">
            <span className="mb-1 block text-qcm-muted dark:text-muted-foreground">Academic year</span>
            <select className={input} value={seasonId} onChange={(e) => setSeasonId(e.target.value)}>
              {seasons.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label} ({s.startsOn} → {s.endsOn})
                </option>
              ))}
            </select>
          </label>
        )}
        <button type="button" className={btn} disabled={pending} onClick={submit}>
          {pending ? "Finalizing…" : "Finalize"}
        </button>
      </div>
      {error ? <p role="alert" className="mt-3 text-sm text-qcm-danger">{error}</p> : null}
      {summary ? (
        <p role="status" className="mt-3 rounded-btn bg-tint px-3 py-2 text-sm text-ink dark:bg-white/5 dark:text-foreground">
          {summary.periodLabel}: {summary.created} group{summary.created === 1 ? "" : "s"} finalized
          {summary.alreadyDone ? `, ${summary.alreadyDone} already done` : ""}
          {summary.noScores ? `, ${summary.noScores} had nobody scoring (skipped)` : ""}.
        </p>
      ) : null}
    </section>
  );
}
