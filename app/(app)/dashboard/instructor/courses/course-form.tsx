"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { COURSE_YEARS } from "@/lib/course-years";
import { createCourse, updateCourse } from "./actions";
import { PaymentWaysFields } from "./payment-ways";

type Initial = {
  id?: string;
  title?: string;
  description?: string | null;
  language?: string;
  price?: number | null;
  studyYear?: string | null;
  thumbnailUrl?: string | null;
  telegramUrl?: string | null;
  examDurationDays?: number | null;
  priceExam?: number | null;
  priceYearly?: number | null;
  priceLifetime?: number | null;
};

export function CourseForm({ initial, hasPaymentAccount = false }: { initial?: Initial; hasPaymentAccount?: boolean }) {
  const router = useRouter();
  const editing = Boolean(initial?.id);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      action={(fd) =>
        startTransition(async () => {
          setError(null);
          const res = editing
            ? await updateCourse(initial!.id!, fd)
            : await createCourse(fd);
          if (!res.ok) setError(res.error);
          else if (!editing && res.id)
            router.push(`/dashboard/instructor/courses/${res.id}`);
          else router.refresh();
        })
      }
      className="rounded-xl border border-qcm-line bg-card p-6 dark:border-white/10"
    >
      <label className="block text-sm font-medium text-foreground">Course title</label>
      <input
        name="title"
        defaultValue={initial?.title ?? ""}
        placeholder="e.g., Cardiologie Clinique"
        className="mt-2 h-11 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground outline-none focus:border-qcm-blue dark:border-white/15"
      />

      <label className="mt-4 block text-sm font-medium text-foreground">Description</label>
      <textarea
        name="description"
        defaultValue={initial?.description ?? ""}
        rows={4}
        placeholder="What students will learn…"
        className="mt-2 w-full rounded-lg border border-qcm-line bg-card p-3 text-base text-foreground outline-none focus:border-qcm-blue dark:border-white/15"
      />

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-sm font-medium text-foreground">Language</label>
          <select
            name="language"
            defaultValue={initial?.language ?? "ar"}
            className="mt-2 h-11 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground dark:border-white/15"
          >
            <option value="ar">Arabic</option>
            <option value="fr">French</option>
            <option value="en">English</option>
          </select>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <label className="block text-sm font-medium text-foreground">Subscription plan prices (DZD)</label>
          <p className="mt-1 text-xs text-qcm-muted dark:text-foreground/60">
            Leave a plan blank to hide it. Set all to 0 to make the course free.
          </p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-medium text-foreground">Exam Access</label>
              <input name="price_exam" type="number" min={0} step={100}
                defaultValue={initial?.priceExam ?? ""}
                placeholder="e.g. 800"
                className="mt-1 h-10 w-full rounded-lg border border-qcm-line bg-card px-3 text-sm text-foreground dark:border-white/15" />
              <p className="mt-0.5 text-[10px] text-qcm-muted dark:text-muted-foreground">{initial?.examDurationDays ?? 30} days</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-foreground">Yearly</label>
              <input name="price_yearly" type="number" min={0} step={100}
                defaultValue={initial?.priceYearly ?? ""}
                placeholder="e.g. 2000"
                className="mt-1 h-10 w-full rounded-lg border border-qcm-line bg-card px-3 text-sm text-foreground dark:border-white/15" />
              <p className="mt-0.5 text-[10px] text-qcm-muted dark:text-muted-foreground">365 days</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-foreground">Lifetime</label>
              <input name="price_lifetime" type="number" min={0} step={100}
                defaultValue={initial?.priceLifetime ?? ""}
                placeholder="e.g. 4000"
                className="mt-1 h-10 w-full rounded-lg border border-qcm-line bg-card px-3 text-sm text-foreground dark:border-white/15" />
              <p className="mt-0.5 text-[10px] text-qcm-muted dark:text-muted-foreground">Forever</p>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4">
        <label className="block text-sm font-medium text-foreground">Which year is this course for?</label>
        <div className="mt-2 flex flex-wrap gap-2">
          {COURSE_YEARS.map((y) => (
            <label
              key={y}
              className="cursor-pointer rounded-full border border-qcm-line px-4 py-2 text-sm font-medium text-foreground transition-colors has-[:checked]:border-qcm-blue has-[:checked]:bg-qcm-blue has-[:checked]:text-white dark:border-white/15"
            >
              <input
                type="radio"
                name="study_year"
                value={y}
                defaultChecked={initial?.studyYear === y}
                className="sr-only"
              />
              {y}
            </label>
          ))}
        </div>
      </div>

      <div className="mt-4">
        <label className="block text-sm font-medium text-foreground">
          Thumbnail (image or YouTube/Vimeo URL)
        </label>
        <input
          name="thumbnail_url"
          type="url"
          defaultValue={initial?.thumbnailUrl ?? ""}
          placeholder="https://…/cover.jpg  or  https://youtube.com/watch?v=…"
          className="mt-2 h-11 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground dark:border-white/15"
        />
        <p className="mt-1 text-xs text-qcm-muted dark:text-foreground/60">
          Paste an image link, or a YouTube/Vimeo link to show a video preview.
        </p>
      </div>

      <div className="mt-4">
        <label className="block text-sm font-medium text-foreground">
          Exam access duration (days)
        </label>
        <input
          name="exam_duration_days"
          type="number"
          min={1}
          max={365}
          defaultValue={initial?.examDurationDays ?? 30}
          placeholder="30"
          className="mt-2 h-11 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground dark:border-white/15"
        />
        <p className="mt-1 text-xs text-qcm-muted dark:text-foreground/60">
          How many days Exam Access lasts for this course. Default: 30 days.
        </p>
      </div>

      <div className="mt-4">
        <label className="block text-sm font-medium text-foreground">
          Telegram group link (optional)
        </label>
        <input
          name="telegram_url"
          type="url"
          defaultValue={initial?.telegramUrl ?? ""}
          placeholder="https://t.me/+xxxxxxxx"
          className="mt-2 h-11 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground dark:border-white/15"
        />
        <p className="mt-1 text-xs text-qcm-muted dark:text-foreground/60">
          Enrolled students will see a &ldquo;Join the course group&rdquo; button. Turn on
          &ldquo;Approve new members&rdquo; in your Telegram group so you can accept real students.
        </p>
      </div>

      {!editing && <PaymentWaysFields hasAccount={hasPaymentAccount} />}

      {error && <p className="mt-4 text-sm font-medium text-destructive">{error}</p>}

      <button
        type="submit"
        disabled={pending}
        className="mt-5 inline-flex items-center justify-center rounded-lg bg-qcm-blue px-6 py-3 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60"
      >
        {pending ? "Saving…" : editing ? "Save changes" : "Create course"}
      </button>
    </form>
  );
}
