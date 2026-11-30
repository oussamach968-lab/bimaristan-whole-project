"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { LETTERS, parseCorrection, type CalcKind } from "@/lib/exam-calc";
import { createCalc, deleteCalc, updateCalc } from "./actions";

export type CalcFormInitial = {
  id?: string;
  title?: string;
  university?: string | null;
  studyYear?: string | null;
  module?: string | null;
  session?: string;
  examYear?: string | null;
  kind?: CalcKind;
  choices?: number;
  correction?: string;
  status?: string;
  slug?: string;
};

const input = "mt-1 h-10 w-full rounded-lg border border-qcm-line bg-card px-3 text-sm text-foreground outline-none focus:border-qcm-blue dark:border-white/15";

/** Exam details + the correction pasted as text ("1. ABC", "2. BD" …), checked before saving. */
export function CalcForm({ initial }: { initial?: CalcFormInitial }) {
  const router = useRouter();
  const editing = !!initial?.id;
  const [kind, setKind] = useState<CalcKind>(initial?.kind ?? "mcq");
  const [choices, setChoices] = useState(initial?.choices ?? 5);
  const [text, setText] = useState(initial?.correction ?? "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const parsed = useMemo(() => (text.trim() ? parseCorrection(text, kind, choices) : null), [text, kind, choices]);

  return (
    <form
      data-testid="calc-form"
      className="flex flex-col gap-5"
      // onSubmit (not action=…): a failed save must keep what the admin typed
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          setMsg(null);
          const r = editing ? await updateCalc(initial!.id!, fd) : await createCalc(fd);
          if (!r.ok) setMsg({ ok: false, text: r.error });
          else if (!editing && r.id) router.push(`/dashboard/admin/exam-calculators/${r.id}?saved=1`);
          else {
            setMsg({ ok: true, text: "Saved." });
            router.refresh();
          }
        });
      }}
    >
      <section className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10">
        <p className="font-semibold text-foreground">The exam</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium text-foreground sm:col-span-2">
            Exam name (what students search for)
            <input name="title" defaultValue={initial?.title ?? ""} placeholder="e.g. Cardiologie EMD1" className={input} data-testid="calc-title" />
          </label>
          <label className="text-sm font-medium text-foreground">
            University / faculty
            <input name="university" defaultValue={initial?.university ?? ""} placeholder="e.g. Constantine 3" className={input} data-testid="calc-university" />
          </label>
          <label className="text-sm font-medium text-foreground">
            Year of study
            <input name="study_year" defaultValue={initial?.studyYear ?? ""} placeholder="e.g. 3rd year" className={input} data-testid="calc-year" />
          </label>
          <label className="text-sm font-medium text-foreground">
            Module
            <input name="module" defaultValue={initial?.module ?? ""} placeholder="e.g. Cardiologie" className={input} />
          </label>
          <label className="text-sm font-medium text-foreground">
            Exam year
            <input name="exam_year" defaultValue={initial?.examYear ?? ""} placeholder="e.g. 2026" className={input} data-testid="calc-exam-year" />
          </label>
          <label className="text-sm font-medium text-foreground">
            Session
            <select name="session" defaultValue={initial?.session ?? "ordinaire"} className={input}>
              <option value="ordinaire">Ordinaire</option>
              <option value="rattrapage">Rattrapage</option>
              <option value="other">Other</option>
            </select>
          </label>
        </div>
      </section>

      <section className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10">
        <p className="font-semibold text-foreground">Correction</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <fieldset className="text-sm">
            <legend className="font-medium text-foreground">Type</legend>
            <div className="mt-1 flex gap-2">
              {(["mcq", "scq"] as const).map((k) => (
                <label key={k} className={`flex flex-1 cursor-pointer items-start gap-2 rounded-lg border p-3 ${kind === k ? "border-qcm-blue bg-qcm-blue/5" : "border-qcm-line dark:border-white/15"}`}>
                  <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="mt-0.5" data-testid={`calc-kind-${k}`} />
                  <span>
                    <span className="font-semibold text-foreground">{k === "mcq" ? "MCQ (QCM)" : "SCQ (QCS)"}</span>
                    <span className="block text-xs text-qcm-muted">{k === "mcq" ? "Several right answers, partly right answers get part of the point" : "One right answer per question"}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="text-sm font-medium text-foreground">
            Choices per question
            <select name="choices" value={choices} onChange={(e) => setChoices(Number(e.target.value))} className={input} data-testid="calc-choices">
              {[3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>{LETTERS.slice(0, n).split("").join(" ")}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="mt-4 block text-sm font-medium text-foreground">
          Paste the correction — one question per line, like “1. ABC”
          <textarea
            name="correction"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={10}
            placeholder={"1. ABC\n2. BD\n3. E\n4. X   (X = cancelled question: everyone gets the point)"}
            className="mt-1 w-full rounded-lg border border-qcm-line bg-card p-3 font-mono text-sm text-foreground outline-none focus:border-qcm-blue dark:border-white/15"
            data-testid="calc-correction"
          />
        </label>
        {parsed && (
          parsed.ok ? (
            <div className="mt-3 rounded-lg bg-qcm-teal/10 p-3 text-sm" data-testid="calc-preview">
              <p className="font-semibold text-qcm-teal">✓ {parsed.answers.length} questions read</p>
              {parsed.warnings.map((w) => <p key={w} className="text-xs text-amber-700">{w}</p>)}
              <div className="mt-2 grid grid-cols-4 gap-1 font-mono text-xs text-foreground sm:grid-cols-8">
                {parsed.answers.map((a, i) => (
                  <span key={i} className="rounded bg-card px-1.5 py-0.5 dark:bg-white/10">{i + 1}. {a}</span>
                ))}
              </div>
            </div>
          ) : (
            <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200" data-testid="calc-parse-error">{parsed.error}</p>
          )
        )}
      </section>

      <section className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm font-medium text-foreground">
          <input type="checkbox" name="publish" value="1" defaultChecked={initial?.status ? initial.status === "published" : true} data-testid="calc-publish" />
          Published (open to everyone)
        </label>
        <button type="submit" disabled={pending || (parsed !== null && !parsed.ok)} className="rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60" data-testid="calc-save">
          {pending ? "Saving…" : editing ? "Save" : "Create the calculator"}
        </button>
        {editing && initial?.slug && (
          <a href={`/exam-calculator/${initial.slug}`} target="_blank" rel="noreferrer" className="text-sm font-semibold text-qcm-blue">Open the public page ↗</a>
        )}
        {editing && (
          <button
            type="button"
            className="ml-auto text-sm font-semibold text-red-700"
            onClick={() => {
              if (!window.confirm("Delete this exam calculator?")) return;
              start(async () => {
                const r = await deleteCalc(initial!.id!);
                if (r.ok) router.push("/dashboard/admin/exam-calculators");
              });
            }}
            data-testid="calc-delete"
          >
            Delete
          </button>
        )}
      </section>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-qcm-teal" : "text-red-700"}`} data-testid="calc-msg">{msg.text}</p>}
    </form>
  );
}
