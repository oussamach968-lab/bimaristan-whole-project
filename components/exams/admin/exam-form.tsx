"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, CheckCircle2, Loader2, Lock, Pencil, PenLine, Trash2, Upload } from "lucide-react";

import {
  deleteExam,
  saveExam,
  setExamPassword,
  setExamStatus,
} from "@/app/(app)/dashboard/admin/exams/actions";
import { CatalogBrowser } from "@/components/exams/admin/catalog-browser";
import { CustomQuestionEditor, emptyDraft, type CustomDraft } from "@/components/exams/admin/custom-question-editor";
import { ExamBulkImport } from "@/components/exams/admin/exam-bulk-import";
import { STATUS_LABEL, fromLocalInput, toLocalInput } from "@/lib/exam-format";
import type { AcademicGroup, AdminExamDetail, AdminExamItem, ExamStatus } from "@/lib/exam-types";
import { cn } from "@/lib/utils";

const card = "hairline min-w-0 rounded-card border bg-card p-5 shadow-card sm:p-6";
const h = "text-base font-medium text-ink dark:text-foreground sm:text-lg";
const note = "mt-1 text-sm text-qcm-muted dark:text-muted-foreground";
const input =
  "h-10 w-full rounded-btn border border-qcm-line bg-card px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60 dark:border-white/15 dark:text-foreground";
const textarea =
  "w-full rounded-btn border border-qcm-line bg-card px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:border-white/15 dark:text-foreground";
const btn =
  "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-btn bg-primary px-4 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60";
const btnGhost =
  "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-btn border border-qcm-line px-4 text-sm font-medium text-ink hover:bg-tint disabled:opacity-60 dark:border-white/15 dark:text-foreground";

type FormItem = AdminExamItem & { key: string };
type PickedModule = { id: string; title: string; activeQuestions: number };

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-qcm-muted dark:text-muted-foreground">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-qcm-muted dark:text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

export function ExamForm({
  groups,
  initial,
}: {
  groups: AcademicGroup[];
  initial: AdminExamDetail | null;
}) {
  const router = useRouter();
  const ex = initial?.exam;
  const locked = (initial?.attemptsCount ?? 0) > 0;

  const [title, setTitle] = useState(ex?.title ?? "");
  const [description, setDescription] = useState(ex?.description ?? "");
  const [instructions, setInstructions] = useState(ex?.instructions ?? "");
  const [duration, setDuration] = useState(String(ex?.durationMinutes ?? 60));
  const [startsAt, setStartsAt] = useState(toLocalInput(ex?.startsAt));
  const [endsAt, setEndsAt] = useState(toLocalInput(ex?.endsAt));
  const [mode, setMode] = useState(ex?.selectionMode ?? "fixed");
  const [count, setCount] = useState(String(ex?.questionCount ?? 20));
  const [allowReview, setAllowReview] = useState(ex?.allowReview ?? true);
  const [release, setRelease] = useState(ex?.resultsRelease ?? "immediately");
  const [maxAttempts, setMaxAttempts] = useState(String(ex?.maxAttempts ?? 1));
  const [groupIds, setGroupIds] = useState<Set<string>>(new Set(initial?.groupIds ?? []));
  const keyN = useRef(0);
  const [items, setItems] = useState<FormItem[]>(() =>
    (initial?.items ?? []).map((q) => ({ ...q, key: `${q.kind}:${q.id}` }))
  );
  // null = closed; key null = writing a new question; otherwise editing that item.
  const [editing, setEditing] = useState<{ key: string | null; draft: CustomDraft } | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkDone, setBulkDone] = useState<string | null>(null);
  const [modules, setModules] = useState<PickedModule[]>(initial?.modules ?? []);

  // Password (optional). "keep" = leave as is (edit only), "none" = no password, "set" = new password.
  const hadPassword = ex?.hasPassword ?? false;
  const [pwMode, setPwMode] = useState<"keep" | "none" | "set">(hadPassword ? "keep" : "none");
  const [pw, setPw] = useState("");

  const [pending, startSave] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  // Id of an exam created by an earlier click whose follow-up step failed (so a retry updates it, never duplicates it).
  const [createdId, setCreatedId] = useState<string | null>(null);

  const snapshot = JSON.stringify([
    title, description, instructions, duration, startsAt, endsAt, mode, count, allowReview, release, maxAttempts,
    [...groupIds].sort(), JSON.stringify(items.map(({ key: _k, ...rest }) => rest)), modules.map((m) => m.id), pwMode, pw,
  ]);
  const [baseline, setBaseline] = useState(snapshot);
  const dirty = snapshot !== baseline;

  function save(publishAfter = false) {
    setMsg(null);
    const dur = Number(duration);
    const att = Number(maxAttempts);
    const cnt = Number(count);
    if (pwMode === "set" && pw.trim().length < 4) {
      setMsg({ ok: false, text: "The password needs at least 4 characters (or choose “No password”)." });
      return;
    }
    startSave(async () => {
      const r = await saveExam({
        id: ex?.id ?? createdId,
        title,
        description,
        instructions,
        durationMinutes: dur,
        startsAt: fromLocalInput(startsAt),
        endsAt: fromLocalInput(endsAt),
        selectionMode: mode,
        questionCount: mode === "random" ? cnt : null,
        allowReview,
        resultsRelease: release,
        maxAttempts: att,
        groupIds: locked ? null : [...groupIds],
        items: locked
          ? null
          : items.map((i) =>
              i.kind === "bank"
                ? { kind: "bank" as const, id: i.id }
                : { kind: "custom" as const, text: i.text, explanation: i.explanation, options: i.options }
            ),
        moduleIds: locked ? null : modules.map((m) => m.id),
      });
      if (!r.ok) {
        setMsg({ ok: false, text: r.error });
        return;
      }
      const id = r.id;
      if (!ex) setCreatedId(id);

      // Password: only touched when the admin chose to change it.
      if (pwMode !== "keep") {
        const p = await setExamPassword(id, pwMode === "set" ? pw : null);
        if (!p.ok) {
          setMsg({ ok: false, text: `The exam was saved, but the password was not: ${p.error}` });
          return;
        }
      }

      if (publishAfter) {
        const st = await setExamStatus(id, "published");
        if (!st.ok) {
          setBaseline(snapshot);
          setMsg({ ok: false, text: `Saved, but it was not published: ${st.error}` });
          if (ex) router.refresh();
          return;
        }
      }

      if (!ex) {
        router.push(`/dashboard/admin/exams/${id}`);
        return;
      }
      setPw("");
      setPwMode(pwMode === "set" ? "keep" : pwMode);
      setBaseline(JSON.stringify([
        title, description, instructions, duration, startsAt, endsAt, mode, count, allowReview, release, maxAttempts,
        [...groupIds].sort(), JSON.stringify(items.map(({ key: _k, ...rest }) => rest)), modules.map((m) => m.id), pwMode === "set" ? "keep" : pwMode, "",
      ]));
      setMsg({ ok: true, text: publishAfter ? "Saved and published." : "Saved." });
      router.refresh();
    });
  }

  function addQuestions(picked: { id: string; text: string; usable: boolean }[]) {
    setItems((cur) => {
      const have = new Set(cur.filter((q) => q.kind === "bank").map((q) => q.id));
      return [
        ...cur,
        ...picked
          .filter((i) => !have.has(i.id))
          .map((i): FormItem => ({ kind: "bank", id: i.id, text: i.text, usable: i.usable, active: true, key: `bank:${i.id}` })),
      ];
    });
  }
  function saveCustom(d: CustomDraft) {
    setItems((cur) => {
      if (editing?.key) {
        return cur.map((i) => (i.key === editing.key && i.kind === "custom" ? { ...i, ...d } : i));
      }
      keyN.current += 1;
      return [...cur, { kind: "custom", id: `new-${keyN.current}`, key: `custom:new-${keyN.current}`, ...d }];
    });
    setEditing(null);
  }
  function addBulk(drafts: CustomDraft[]) {
    setItems((cur) => [
      ...cur,
      ...drafts.map((d): FormItem => {
        keyN.current += 1;
        return { kind: "custom", id: `new-${keyN.current}`, key: `custom:new-${keyN.current}`, ...d };
      }),
    ]);
    setBulkOpen(false);
    setBulkDone(`${drafts.length} question${drafts.length === 1 ? "" : "s"} added below. Click Save to keep them.`);
  }
  function addModules(items: PickedModule[]) {
    setModules((cur) => {
      const have = new Set(cur.map((m) => m.id));
      return [...cur, ...items.filter((i) => !have.has(i.id))];
    });
  }
  // Move an item up/down among the ones currently shown (all in fixed mode, own questions only in random mode).
  function move(key: string, d: -1 | 1, shownKeys: string[]) {
    setItems((cur) => {
      const pos = shownKeys.indexOf(key);
      const other = shownKeys[pos + d];
      if (pos < 0 || other === undefined) return cur;
      const a = cur.findIndex((x) => x.key === key);
      const b = cur.findIndex((x) => x.key === other);
      const n = [...cur];
      [n[a], n[b]] = [n[b], n[a]];
      return n;
    });
  }

  const customItems = items.filter((i) => i.kind === "custom");
  const shown = mode === "fixed" ? items : customItems;
  const shownKeys = shown.map((i) => i.key);

  function renderList(list: FormItem[]) {
    if (list.length === 0) return null;
    return (
      <ol className="divide-y divide-qcm-line/60 rounded-card border border-qcm-line dark:divide-white/10 dark:border-white/15">
        {list.map((q, i) => (
          <li key={q.key} className="flex items-start gap-3 p-3 text-sm">
            <span className="mt-0.5 w-6 shrink-0 text-right text-qcm-muted dark:text-muted-foreground">{i + 1}.</span>
            <span className="min-w-0 flex-1 text-ink dark:text-foreground">
              {q.kind === "custom" ? (
                <span className="mr-2 inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                  <PenLine className="size-3" aria-hidden /> Your question
                </span>
              ) : null}
              {q.text || "(empty question)"}
              {q.kind === "custom" ? (
                <span className="mt-0.5 block text-xs text-qcm-muted dark:text-muted-foreground">
                  {q.options.length} options · {q.options.filter((o) => o.correct).length} correct
                </span>
              ) : !q.active || !q.usable ? (
                <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-qcm-danger/10 px-2 py-0.5 text-xs text-qcm-danger">
                  <AlertTriangle className="size-3" aria-hidden />
                  {!q.active ? "inactive — will be skipped" : "incomplete — will be skipped"}
                </span>
              ) : null}
            </span>
            {!locked ? (
              <span className="flex shrink-0 gap-1">
                {q.kind === "custom" ? (
                  <button type="button" aria-label="Edit question" className="rounded p-1.5 hover:bg-tint" onClick={() => setEditing({ key: q.key, draft: { text: q.text, explanation: q.explanation, options: q.options.map((o) => ({ ...o })) } })}>
                    <Pencil className="size-4" />
                  </button>
                ) : null}
                <button type="button" aria-label="Move up" className="rounded p-1.5 hover:bg-tint disabled:opacity-30" disabled={i === 0} onClick={() => move(q.key, -1, shownKeys)}>
                  <ArrowUp className="size-4" />
                </button>
                <button type="button" aria-label="Move down" className="rounded p-1.5 hover:bg-tint disabled:opacity-30" disabled={i === list.length - 1} onClick={() => move(q.key, 1, shownKeys)}>
                  <ArrowDown className="size-4" />
                </button>
                <button type="button" aria-label="Remove question" className="rounded p-1.5 text-qcm-danger hover:bg-qcm-danger/10" onClick={() => setItems((c) => c.filter((x) => x.key !== q.key))}>
                  <Trash2 className="size-4" />
                </button>
              </span>
            ) : null}
          </li>
        ))}
      </ol>
    );
  }

  function ownQuestionBox() {
    if (locked) return null;
    if (editing) return <CustomQuestionEditor key={editing.key ?? "new"} initial={editing.draft} onSave={saveCustom} onCancel={() => setEditing(null)} />;
    if (bulkOpen) return <ExamBulkImport onAdd={addBulk} onClose={() => setBulkOpen(false)} />;
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnGhost} onClick={() => { setBulkDone(null); setEditing({ key: null, draft: emptyDraft() }); }}>
            <PenLine className="size-4" aria-hidden /> Write your own question
          </button>
          <button type="button" className={btnGhost} onClick={() => { setBulkDone(null); setBulkOpen(true); }} data-testid="exam-bulk-open">
            <Upload className="size-4" aria-hidden /> Import many questions
          </button>
        </div>
        {bulkDone && <p role="status" className="text-sm font-medium text-positive-deep dark:text-positive" data-testid="exam-bulk-done">{bulkDone}</p>}
      </div>
    );
  }

  const poolTotal = modules.reduce((s, m) => s + m.activeQuestions, 0);

  return (
    <div className="space-y-5">
      {locked ? (
        <div className="flex items-start gap-3 rounded-card border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            Students have already started this exam, so its duration, groups and questions are locked to keep
            everyone&apos;s exam identical. You can still change the title, texts, dates, attempts and result settings.
          </p>
        </div>
      ) : null}

      {/* ----------------------------- basics ----------------------------- */}
      <section className={card}>
        <h2 className={h}>Basics</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="Title">
              <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="e.g. Exam blanc — Cardiology" />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Short description (shown on the exam card)">
              <textarea className={textarea} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Instructions (shown before the student starts)">
              <textarea className={textarea} rows={4} value={instructions} onChange={(e) => setInstructions(e.target.value)} maxLength={8000} />
            </Field>
          </div>
          <Field label="Duration (minutes)" hint="Each student gets the full duration from the moment they start.">
            <input className={input} type="number" min={1} max={600} value={duration} onChange={(e) => setDuration(e.target.value)} disabled={locked} />
          </Field>
          <Field label="Attempts per student" hint="You can allow extra attempts for one student later.">
            <input className={input} type="number" min={1} max={10} value={maxAttempts} onChange={(e) => setMaxAttempts(e.target.value)} />
          </Field>
          <Field label="Opens (Algeria time)" hint="Leave empty to open as soon as it is published.">
            <input className={input} type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
          </Field>
          <Field label="Last moment to START (Algeria time)" hint="Students who started before this keep their full time.">
            <input className={input} type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
          </Field>
        </div>
      </section>

      {/* ----------------------------- results ----------------------------- */}
      <section className={card}>
        <h2 className={h}>Results</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Show results">
            <select className={input} value={release} onChange={(e) => setRelease(e.target.value as typeof release)}>
              <option value="immediately">Right after the student submits</option>
              <option value="after_close">Only after the exam closes</option>
            </select>
          </Field>
          <Field label="Correction (right answers + explanations)">
            <select className={input} value={allowReview ? "yes" : "no"} onChange={(e) => setAllowReview(e.target.value === "yes")}>
              <option value="yes">Allowed, when results are shown</option>
              <option value="no">Score only</option>
            </select>
          </Field>
        </div>
        <p className={note}>
          “After the exam closes” waits until the exam is closed (or its start window and every running attempt have
          ended), so nobody can see answers while others are still sitting it.
        </p>
      </section>

      {/* ---------------------------- password ---------------------------- */}
      <section className={card}>
        <h2 className={h}>Password (optional)</h2>
        <p className={note}>
          Leave it off and any student in the chosen groups can start the exam. With a password, students must type it
          to start. It is stored scrambled, so nobody (including you) can read it back — write it down. 5 wrong tries
          lock a student out of this exam for 15 minutes.
        </p>
        <fieldset className="mt-3 space-y-2 text-sm">
          {hadPassword ? (
            <label className="flex items-center gap-2 text-ink dark:text-foreground">
              <input type="radio" name="pwmode" className="accent-[#2563EB]" checked={pwMode === "keep"} onChange={() => setPwMode("keep")} />
              Keep the current password
            </label>
          ) : null}
          <label className="flex items-center gap-2 text-ink dark:text-foreground">
            <input type="radio" name="pwmode" className="accent-[#2563EB]" checked={pwMode === "none"} onChange={() => setPwMode("none")} />
            No password
          </label>
          <label className="flex items-center gap-2 text-ink dark:text-foreground">
            <input type="radio" name="pwmode" className="accent-[#2563EB]" checked={pwMode === "set"} onChange={() => setPwMode("set")} />
            {hadPassword ? "Set a new password" : "Require a password"}
          </label>
        </fieldset>
        {pwMode === "set" ? (
          <div className="mt-3 max-w-xs">
            <Field label="Password (4–100 characters)">
              <input className={input} type="text" autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} maxLength={100} />
            </Field>
          </div>
        ) : null}
      </section>

      {/* ----------------------------- groups ----------------------------- */}
      <section className={card}>
        <h2 className={h}>Who can take it</h2>
        <p className={note}>Students see the exam only if their academic group is ticked. At least one group is required to publish.</p>
        {groups.length === 0 ? (
          <p className="mt-3 text-sm text-qcm-muted dark:text-muted-foreground">No academic groups exist yet.</p>
        ) : (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {groups.map((g) => (
              <li key={g.id}>
                <label className={cn("flex cursor-pointer items-center gap-3 rounded-btn border border-qcm-line p-3 text-sm dark:border-white/15", locked && "cursor-not-allowed opacity-60")}>
                  <input
                    type="checkbox"
                    className="size-4 accent-[#2563EB]"
                    disabled={locked}
                    checked={groupIds.has(g.id)}
                    onChange={(e) => {
                      const n = new Set(groupIds);
                      if (e.target.checked) n.add(g.id);
                      else n.delete(g.id);
                      setGroupIds(n);
                    }}
                  />
                  <span className="text-ink dark:text-foreground">{g.label}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ---------------------------- questions ---------------------------- */}
      <section className={card}>
        <h2 className={h}>Questions</h2>
        <fieldset disabled={locked} className="mt-3 flex flex-wrap gap-4 text-sm disabled:opacity-60">
          <label className="inline-flex items-center gap-2 text-ink dark:text-foreground">
            <input type="radio" name="mode" className="accent-[#2563EB]" checked={mode === "fixed"} onChange={() => setMode("fixed")} />
            Fixed list — everyone gets the same questions
          </label>
          <label className="inline-flex items-center gap-2 text-ink dark:text-foreground">
            <input type="radio" name="mode" className="accent-[#2563EB]" checked={mode === "random"} onChange={() => setMode("random")} />
            Random draw from modules — each student gets their own set
          </label>
        </fieldset>
        <p className={note}>
          Questions are copied into each student&apos;s exam when they start, so later edits to the question bank never
          change an exam in progress.
        </p>

        {mode === "fixed" ? (
          <div className="mt-4 space-y-4">
            {!locked ? <CatalogBrowser mode="questions" onAddQuestions={addQuestions} /> : null}
            {ownQuestionBox()}
            <div>
              <p className="mb-2 text-sm font-medium text-ink dark:text-foreground">
                In this exam: {items.length} question{items.length === 1 ? "" : "s"}
              </p>
              {items.length === 0 ? (
                <p className="rounded-card border border-dashed border-qcm-line p-4 text-sm text-qcm-muted dark:border-white/15 dark:text-muted-foreground">
                  No questions yet. Pick questions from the bank above, or write your own.
                </p>
              ) : (
                renderList(items)
              )}
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <Field label="Random questions per student" hint={`The pool currently has ${poolTotal} active questions.`}>
              <input className={cn(input, "max-w-40")} type="number" min={1} max={300} value={count} onChange={(e) => setCount(e.target.value)} disabled={locked} />
            </Field>
            {!locked ? <CatalogBrowser mode="modules" onAddModules={addModules} /> : null}
            <div>
              <p className="mb-2 text-sm font-medium text-ink dark:text-foreground">Pool modules</p>
              {modules.length === 0 ? (
                <p className="rounded-card border border-dashed border-qcm-line p-4 text-sm text-qcm-muted dark:border-white/15 dark:text-muted-foreground">
                  No modules yet. Pick a faculty, year and unit above, then add modules.
                </p>
              ) : (
                <ul className="divide-y divide-qcm-line/60 rounded-card border border-qcm-line dark:divide-white/10 dark:border-white/15">
                  {modules.map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                      <span className="text-ink dark:text-foreground">
                        {m.title} <span className="text-qcm-muted dark:text-muted-foreground">· {m.activeQuestions} questions</span>
                      </span>
                      {!locked ? (
                        <button type="button" aria-label="Remove module" className="rounded p-1.5 text-qcm-danger hover:bg-qcm-danger/10" onClick={() => setModules((c) => c.filter((x) => x.id !== m.id))}>
                          <Trash2 className="size-4" />
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="space-y-3 border-t border-qcm-line/60 pt-4 dark:border-white/10">
              <div>
                <p className="text-sm font-medium text-ink dark:text-foreground">Your own questions (optional)</p>
                <p className={note}>Always given to every student, before the random ones. Total per student: {customItems.length} + {Number(count) || 0} random.</p>
              </div>
              {ownQuestionBox()}
              {renderList(customItems)}
            </div>
          </div>
        )}
      </section>

      {/* ------------------------------ save ------------------------------ */}
      <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center gap-3 rounded-card border border-qcm-line bg-card/95 p-3 shadow-card backdrop-blur dark:border-white/15">
        <button type="button" className={ex?.status === "draft" ? btnGhost : btn} onClick={() => save(false)} disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {pending ? "Saving…" : ex ? "Save changes" : "Create exam (as draft)"}
        </button>
        {ex?.status === "draft" ? (
          <button type="button" className={btn} onClick={() => save(true)} disabled={pending}>
            Save &amp; publish
          </button>
        ) : null}
        {dirty && !pending ? <span className="text-sm text-amber-700 dark:text-amber-300">Unsaved changes</span> : null}
        {msg ? (
          <p role={msg.ok ? "status" : "alert"} className={cn("inline-flex items-center gap-1.5 text-sm", msg.ok ? "text-positive-deep dark:text-positive" : "text-qcm-danger")}>
            {msg.ok ? <CheckCircle2 className="size-4" aria-hidden /> : <AlertTriangle className="size-4" aria-hidden />}
            {msg.text}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Status + password (edit page only)                                 */
/* ------------------------------------------------------------------ */

export function StatusCard({
  examId,
  status,
  attemptsCount,
}: {
  examId: string;
  status: ExamStatus;
  attemptsCount: number;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function go(next: ExamStatus) {
    setError(null);
    start(async () => {
      const r = await setExamStatus(examId, next);
      if (!r.ok) setError(r.error);
      else router.refresh();
    });
  }
  function remove() {
    if (!window.confirm("Delete this draft exam? This cannot be undone.")) return;
    setError(null);
    start(async () => {
      const r = await deleteExam(examId);
      if (!r.ok) setError(r.error);
      else router.push("/dashboard/admin/exams");
    });
  }

  const actions: { label: string; to: ExamStatus; primary?: boolean; hide?: boolean }[] = [
    { label: "Unpublish (back to draft)", to: "draft", hide: status !== "published" || attemptsCount > 0 },
    { label: "Close exam", to: "closed", hide: status !== "published" },
    { label: "Reopen", to: "published", hide: status !== "closed" },
    { label: "Archive", to: "archived", hide: status !== "closed" && status !== "draft" },
    { label: "Restore (as closed)", to: "closed", hide: status !== "archived" },
  ];

  return (
    <section className={card}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className={h}>Status</h2>
        <span className="rounded-full bg-tint px-3 py-1 text-sm font-medium text-primary">{STATUS_LABEL[status]}</span>
      </div>
      <p className={note}>
        Draft: hidden from students. Published: students in the chosen groups can start it. Closed: nobody can start;
        running attempts finish normally. Archived: kept for history.
        {status === "draft" ? " To publish, use “Save & publish” at the bottom of this page — it saves everything you changed first." : ""}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {actions
          .filter((a) => !a.hide)
          .map((a) => (
            <button key={a.label} type="button" disabled={pending} onClick={() => go(a.to)} className={a.primary ? btn : btnGhost}>
              {a.label}
            </button>
          ))}
        {status === "draft" && attemptsCount === 0 ? (
          <button type="button" disabled={pending} onClick={remove} className={cn(btnGhost, "text-qcm-danger")}>
            Delete draft
          </button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-qcm-danger">
          {error}
        </p>
      ) : null}
    </section>
  );
}
