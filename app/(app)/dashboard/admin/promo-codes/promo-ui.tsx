"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";

import { createPromoCode, deletePromoCode, setPromoActive } from "./actions";

type Opt = { id: string; title: string };

const field =
  "mt-1 h-10 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground outline-none focus:border-qcm-blue dark:border-white/15";

function Picker({ name, options, label }: { name: string; options: Opt[]; label: string }) {
  const [only, setOnly] = useState(false);
  if (options.length === 0) return null;
  return (
    <div className="mt-2 rounded-lg border border-qcm-line p-3 dark:border-white/10">
      <label className="flex items-center gap-2 text-sm text-foreground">
        <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} data-testid={`only-${name}`} />
        Only some {label}
      </label>
      {only && (
        <div className="mt-2 max-h-48 space-y-1 overflow-y-auto">
          {options.map((o) => (
            <label key={o.id} className="flex items-center gap-2 text-sm text-foreground">
              <input type="checkbox" name={name} value={o.id} />
              <span className="min-w-0 break-words">{o.title}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

export function CreatePromoForm({ courses, packs, plans, books = [] }: { courses: Opt[]; packs: Opt[]; plans: Opt[]; books?: Opt[] }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"percent" | "fixed">("percent");
  const [on, setOn] = useState({ course: true, pack: true, subscription: true, book: true });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid="promo-new"
        className="inline-flex items-center gap-1.5 rounded-lg bg-qcm-blue px-4 py-2.5 text-sm font-semibold text-white hover:bg-qcm-blue/90"
      >
        <Plus className="size-4" aria-hidden /> New promo code
      </button>
    );
  }

  return (
    <form
      ref={form}
      data-testid="promo-form"
      className="rounded-2xl border border-qcm-line bg-card p-5 dark:border-white/10"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setMsg(null);
        start(async () => {
          const r = await createPromoCode(fd);
          if (r.ok) {
            setMsg({ ok: true, text: "Promo code created." });
            form.current?.reset();
            setOpen(false);
            router.refresh();
          } else setMsg({ ok: false, text: r.error });
        });
      }}
    >
      <p className="text-base font-semibold text-foreground">New promo code</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <label className="text-sm font-medium text-foreground">
          Code
          <input name="code" placeholder="BIMA20" className={`${field} font-mono uppercase`} data-testid="pf-code" autoComplete="off" />
        </label>
        <label className="text-sm font-medium text-foreground">
          Type
          <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as "percent" | "fixed")} className={field} data-testid="pf-kind">
            <option value="percent">Percent (%)</option>
            <option value="fixed">Fixed amount (DZD)</option>
          </select>
        </label>
        <label className="text-sm font-medium text-foreground">
          {kind === "percent" ? "Discount (%)" : "Discount (DZD)"}
          <input name="value" inputMode="numeric" placeholder={kind === "percent" ? "20" : "1000"} className={field} data-testid="pf-value" />
        </label>
      </div>

      <p className="mt-4 text-sm font-medium text-foreground">Works on</p>
      <div className="mt-1 flex flex-wrap gap-4 text-sm text-foreground">
        {(["course", "pack", "subscription", "book"] as const).map((k) => (
          <label key={k} className="flex items-center gap-2">
            <input type="checkbox" name="applies_to" value={k} checked={on[k]} onChange={(e) => setOn({ ...on, [k]: e.target.checked })} data-testid={`pf-on-${k}`} />
            {k === "course" ? "Courses" : k === "pack" ? "Packs" : k === "book" ? "Ebooks" : "MCQ subscriptions"}
          </label>
        ))}
      </div>
      {on.course && <Picker name="course_ids" options={courses} label="courses" />}
      {on.pack && <Picker name="pack_ids" options={packs} label="packs" />}
      {on.subscription && <Picker name="plan_ids" options={plans} label="subscription plans" />}
      {on.book && <Picker name="book_ids" options={books} label="ebooks" />}

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <label className="text-sm font-medium text-foreground">
          Starts (optional)
          <input type="date" name="starts_at" className={field} />
        </label>
        <label className="text-sm font-medium text-foreground">
          Ends (optional)
          <input type="date" name="expires_at" className={field} data-testid="pf-ends" />
        </label>
        <label className="text-sm font-medium text-foreground">
          Max uses (optional)
          <input name="max_uses" inputMode="numeric" placeholder="No limit" className={field} data-testid="pf-max" />
        </label>
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm text-foreground">
        <input type="checkbox" name="once_per_student" defaultChecked data-testid="pf-once" /> Once per student
      </label>
      <label className="mt-3 block text-sm font-medium text-foreground">
        Note for you (optional)
        <input name="note" placeholder="e.g. Instagram campaign, November" className={field} />
      </label>

      <div className="mt-4 flex gap-2">
        <button type="submit" disabled={pending} className="rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60" data-testid="pf-save">
          {pending ? "Creating…" : "Create code"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-qcm-line px-5 py-2.5 text-sm font-medium text-foreground dark:border-white/15">
          Cancel
        </button>
      </div>
      {msg && (
        <p role="status" data-testid="pf-msg" className={`mt-3 text-sm font-medium ${msg.ok ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}`}>
          {msg.text}
        </p>
      )}
    </form>
  );
}

export function PromoRowActions({ id, active }: { id: string; active: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={pending}
          data-testid="promo-toggle"
          onClick={() =>
            start(async () => {
              const r = await setPromoActive(id, !active);
              if (!r.ok) setErr(r.error);
              router.refresh();
            })
          }
          className="rounded-lg border border-qcm-line px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-black/[0.03] disabled:opacity-60 dark:border-white/15"
        >
          {active ? "Switch off" : "Switch on"}
        </button>
        <button
          type="button"
          aria-label="Delete code"
          disabled={pending}
          data-testid="promo-delete"
          onClick={() => {
            if (!window.confirm("Delete this promo code?")) return;
            start(async () => {
              const r = await deletePromoCode(id);
              if (!r.ok) setErr(r.error);
              else router.refresh();
            });
          }}
          className="text-qcm-muted hover:text-red-600 dark:text-muted-foreground"
        >
          <Trash2 className="size-4" />
        </button>
      </div>
      {err && <p className="max-w-[16rem] text-right text-xs font-medium text-red-700 dark:text-red-300" data-testid="promo-row-error">{err}</p>}
    </div>
  );
}
