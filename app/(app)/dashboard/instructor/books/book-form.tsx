"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { COURSE_YEARS } from "@/lib/course-years";
import { PaymentWaysFields } from "../courses/payment-ways";
import { createBook, updateBook } from "./actions";

export type BookFormInitial = {
  id?: string;
  title?: string;
  authorName?: string;
  description?: string | null;
  studyYear?: string | null;
  kind?: string;
  language?: string;
  priceExam?: number | null;
  priceYearly?: number | null;
  priceLifetime?: number | null;
  examDurationDays?: number;
  paymentMethods?: string[];
};

const KINDS: { key: string; label: string; hint: string }[] = [
  { key: "resume", label: "Summary (résumé)", hint: "Short revision summaries of the lessons" },
  { key: "reorganization", label: "Reorganization", hint: "The course reorganized / restructured" },
  { key: "mcq", label: "MCQ book", hint: "Questions and corrections" },
  { key: "others", label: "Others (doctors)", hint: "Books for doctors and residents: ECG, emergencies…" },
];

const input = "mt-2 h-11 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground outline-none focus:border-qcm-blue dark:border-white/15";

/** Create / edit an ebook's details (title, author, year, type, prices, ways to pay). */
export function BookForm({ initial, hasPaymentAccount, defaultAuthor }: { initial?: BookFormInitial; hasPaymentAccount: boolean; defaultAuthor: string }) {
  const router = useRouter();
  const editing = Boolean(initial?.id);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      data-testid="book-form"
      action={(fd) =>
        start(async () => {
          setMsg(null);
          const r = editing ? await updateBook(initial!.id!, fd) : await createBook(fd);
          if (!r.ok) setMsg({ ok: false, text: r.error });
          else if (!editing && r.id) router.push(`/dashboard/instructor/books/${r.id}`);
          else {
            setMsg({ ok: true, text: "Saved." });
            router.refresh();
          }
        })
      }
      className="rounded-xl border border-qcm-line bg-card p-6 dark:border-white/10"
    >
      <label className="block text-sm font-medium text-foreground">
        Book title
        <input name="title" defaultValue={initial?.title ?? ""} placeholder="e.g., Résumé de Cardiologie" className={input} data-testid="book-title" />
      </label>
      <label className="mt-4 block text-sm font-medium text-foreground">
        Author&apos;s name (shown on the book)
        <input name="author_name" defaultValue={initial?.authorName ?? defaultAuthor} className={input} data-testid="book-author" />
      </label>
      <label className="mt-4 block text-sm font-medium text-foreground">
        Description
        <textarea name="description" defaultValue={initial?.description ?? ""} rows={4} placeholder="What is inside, who it is for…" className="mt-2 w-full rounded-lg border border-qcm-line bg-card p-3 text-base text-foreground outline-none focus:border-qcm-blue dark:border-white/15" />
      </label>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium text-foreground">
          Year
          <select name="study_year" defaultValue={initial?.studyYear ?? ""} className={input} data-testid="book-year">
            <option value="">All years</option>
            {COURSE_YEARS.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium text-foreground">
          Language
          <select name="language" defaultValue={initial?.language ?? "fr"} className={input}>
            <option value="fr">French</option>
            <option value="en">English</option>
            <option value="ar">Arabic</option>
          </select>
        </label>
      </div>

      <fieldset className="mt-4">
        <legend className="text-sm font-medium text-foreground">Type of book</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {KINDS.map((k) => (
            <label key={k.key} className="flex items-start gap-3 rounded-lg border border-qcm-line p-3 text-sm dark:border-white/15">
              <input type="radio" name="kind" value={k.key} defaultChecked={(initial?.kind ?? "resume") === k.key} className="mt-1 size-4" data-testid={`kind-${k.key}`} />
              <span>
                <span className="font-semibold text-foreground">{k.label}</span>
                <span className="block text-xs text-qcm-muted dark:text-muted-foreground">{k.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-5">
        <legend className="text-sm font-medium text-foreground">Prices (DZD) — leave a plan empty to not sell it. All empty = free book.</legend>
        <div className="mt-2 grid gap-4 sm:grid-cols-3">
          <label className="block text-xs font-medium text-qcm-muted dark:text-muted-foreground">
            Exam access
            <input name="price_exam" type="number" min={0} inputMode="numeric" defaultValue={initial?.priceExam ?? ""} className={input} data-testid="price-exam" />
          </label>
          <label className="block text-xs font-medium text-qcm-muted dark:text-muted-foreground">
            Yearly
            <input name="price_yearly" type="number" min={0} inputMode="numeric" defaultValue={initial?.priceYearly ?? ""} className={input} data-testid="price-yearly" />
          </label>
          <label className="block text-xs font-medium text-qcm-muted dark:text-muted-foreground">
            Lifetime
            <input name="price_lifetime" type="number" min={0} inputMode="numeric" defaultValue={initial?.priceLifetime ?? ""} className={input} data-testid="price-lifetime" />
          </label>
        </div>
        <label className="mt-3 block max-w-[220px] text-xs font-medium text-qcm-muted dark:text-muted-foreground">
          Exam access lasts (days)
          <input name="exam_duration_days" type="number" min={1} max={365} defaultValue={initial?.examDurationDays ?? 30} className={input} />
        </label>
      </fieldset>

      <PaymentWaysFields defaults={initial?.paymentMethods} hasAccount={hasPaymentAccount} what="book" />

      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`mt-4 text-sm ${msg.ok ? "text-qcm-teal" : "text-red-700 dark:text-red-300"}`} data-testid="book-form-msg">
          {msg.text}
        </p>
      )}
      <button type="submit" disabled={pending} className="mt-5 rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60" data-testid="book-save">
        {pending ? "Saving…" : editing ? "Save details" : "Create book"}
      </button>
    </form>
  );
}
