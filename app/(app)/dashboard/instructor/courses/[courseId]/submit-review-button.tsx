"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { submitForReview } from "../actions";

export function SubmitReviewButton({ courseId }: { courseId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="text-right">
      <button
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const res = await submitForReview(courseId);
            if (!res.ok) setError(res.error);
            else router.refresh();
          })
        }
        disabled={pending}
        className="rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-medium text-white hover:bg-qcm-blue/90 disabled:opacity-60"
      >
        {pending ? "Submitting…" : "Submit for review"}
      </button>
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}
