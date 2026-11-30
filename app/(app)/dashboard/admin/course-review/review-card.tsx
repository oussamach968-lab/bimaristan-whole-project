"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";

import type { PendingCourse } from "@/lib/instructor-loader";
import { approveCourse, rejectCourse } from "./actions";

export function ReviewCard({ course }: { course: PendingCourse }) {
  const router = useRouter();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function doApprove() {
    setError(null);
    startTransition(async () => {
      const res = await approveCourse(course.id);
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  }
  function doReject() {
    setError(null);
    startTransition(async () => {
      const res = await rejectCourse(course.id, reason);
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  }

  return (
    <div className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-semibold text-foreground">{course.title}</p>
          <p className="mt-0.5 text-sm text-qcm-muted dark:text-foreground/60">
            by {course.instructorName}
            {course.studyYear ? ` · ${course.studyYear}` : ""}
            {course.price ? ` · ${course.price.toLocaleString()} DZD` : " · Free"}
          </p>
          {course.description && (
            <p className="mt-2 max-w-xl text-sm text-foreground/80">{course.description}</p>
          )}
        </div>
      </div>

      {!rejecting ? (
        <div className="mt-4 flex gap-2">
          <button
            onClick={doApprove}
            disabled={pending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-qcm-teal px-5 py-2 text-sm font-semibold text-white hover:bg-qcm-teal/90 disabled:opacity-60"
          >
            <Check className="size-4" /> Approve &amp; publish
          </button>
          <button
            onClick={() => setRejecting(true)}
            disabled={pending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-qcm-line px-5 py-2 text-sm font-medium text-foreground hover:bg-qcm-tintbg dark:border-white/15 dark:hover:bg-white/5"
          >
            <X className="size-4" /> Reject
          </button>
        </div>
      ) : (
        <div className="mt-4">
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            placeholder="Reason for rejection (the instructor will see this)…"
            className="w-full rounded-lg border border-qcm-line bg-card p-3 text-sm text-foreground outline-none focus:border-qcm-blue dark:border-white/15"
          />
          <div className="mt-2 flex gap-2">
            <button
              onClick={doReject}
              disabled={pending}
              className="rounded-lg bg-destructive px-5 py-2 text-sm font-semibold text-white hover:bg-destructive/90 disabled:opacity-60"
            >
              Confirm reject
            </button>
            <button
              onClick={() => { setRejecting(false); setReason(""); }}
              className="rounded-lg border border-qcm-line px-5 py-2 text-sm font-medium text-foreground dark:border-white/15"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {error && <p className="mt-3 text-sm font-medium text-destructive">{error}</p>}
    </div>
  );
}
