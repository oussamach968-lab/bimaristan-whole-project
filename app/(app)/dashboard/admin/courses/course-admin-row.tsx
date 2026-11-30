"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2, Megaphone, Check } from "lucide-react";

import { deleteCourse, setCourseMarketing } from "./actions";

const STATUS_BADGE: Record<string, string> = {
  published: "bg-qcm-teal/15 text-qcm-teal",
  draft: "bg-black/5 text-ink dark:bg-white/10 dark:text-foreground",
  pending_review: "bg-amber-500/15 text-amber-600",
  unpublished: "bg-black/5 text-qcm-muted dark:bg-white/10 dark:text-muted-foreground",
};

export function CourseAdminRow({
  course,
}: {
  course: {
    id: string; title: string; status: string; price: number;
    instructorName: string; boostRank: number; discountPercent: number;
  };
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [boost, setBoost] = useState(String(course.boostRank));
  const [discount, setDiscount] = useState(String(course.discountPercent));
  const [days, setDays] = useState("7");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function remove() {
    setError(null);
    startTransition(async () => {
      const res = await deleteCourse(course.id);
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  }
  function saveMarketing() {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const res = await setCourseMarketing(
        course.id,
        Number(boost) || 0,
        Number(discount) || 0,
        Number(days) || 0
      );
      if (!res.ok) setError(res.error);
      else {
        setSaved(true);
        router.refresh();
      }
    });
  }

  const inputClass =
    "h-9 w-20 rounded-lg border border-qcm-line bg-card px-2 text-sm text-foreground dark:border-white/15";

  return (
    <li className="p-4">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">{course.title}</p>
          <p className="truncate text-xs text-qcm-muted dark:text-foreground/60">
            by {course.instructorName} · {course.price.toLocaleString()} DZD
            {course.boostRank > 0 ? ` · ★ boost ${course.boostRank}` : ""}
            {course.discountPercent > 0 ? ` · -${course.discountPercent}%` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${STATUS_BADGE[course.status] ?? STATUS_BADGE.draft}`}>
            {course.status.replace("_", " ")}
          </span>
          <button onClick={() => setMarketing((m) => !m)} aria-label="Boost & discount" className="text-qcm-muted hover:text-qcm-blue dark:text-muted-foreground">
            <Megaphone className="size-4" />
          </button>
          <button onClick={() => setConfirming(true)} aria-label="Delete course" className="text-qcm-muted hover:text-destructive dark:text-muted-foreground">
            <Trash2 className="size-4" />
          </button>
        </div>
      </div>

      {marketing && (
        <div className="mt-3 rounded-lg border border-qcm-line bg-black/[0.02] p-3 dark:border-white/10 dark:bg-white/5">
          <div className="flex flex-wrap items-end gap-4">
            <label className="text-xs font-medium text-foreground">
              Boost rank
              <input value={boost} onChange={(e) => setBoost(e.target.value)} type="number" min={0} className={`mt-1 block ${inputClass}`} />
              <span className="mt-1 block text-[10px] text-qcm-muted dark:text-muted-foreground">higher = first in Explore</span>
            </label>
            <label className="text-xs font-medium text-foreground">
              Discount %
              <input value={discount} onChange={(e) => setDiscount(e.target.value)} type="number" min={0} max={100} className={`mt-1 block ${inputClass}`} />
            </label>
            <label className="text-xs font-medium text-foreground">
              For (days)
              <input value={days} onChange={(e) => setDays(e.target.value)} type="number" min={0} className={`mt-1 block ${inputClass}`} />
              <span className="mt-1 block text-[10px] text-qcm-muted dark:text-muted-foreground">0 = no end date</span>
            </label>
            <button onClick={saveMarketing} disabled={pending} className="inline-flex h-9 items-center gap-1 rounded-lg bg-qcm-blue px-4 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60">
              <Check className="size-4" /> {pending ? "Saving…" : "Apply"}
            </button>
            {saved && <span className="text-xs font-medium text-qcm-teal">Saved</span>}
          </div>
        </div>
      )}

      {confirming && (
        <div className="mt-3 rounded-lg border border-destructive/30 bg-destructive/10 p-3">
          <p className="text-sm font-medium text-foreground">
            Delete &ldquo;{course.title}&rdquo;? It will be archived and hidden from students.
            Enrollments &amp; purchases are kept for accounting.
          </p>
          <div className="mt-2 flex gap-2">
            <button onClick={remove} disabled={pending} className="rounded-lg bg-destructive px-4 py-2 text-sm font-semibold text-white hover:bg-destructive/90 disabled:opacity-60">
              {pending ? "Deleting…" : "Yes, delete"}
            </button>
            <button onClick={() => setConfirming(false)} className="rounded-lg border border-qcm-line px-4 py-2 text-sm font-medium text-foreground dark:border-white/15">
              Cancel
            </button>
          </div>
        </div>
      )}

      {error && <p className="mt-2 text-sm font-medium text-destructive">{error}</p>}
    </li>
  );
}
