"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { publishBook, rejectBook, unpublishBook } from "../../instructor/books/actions";

export function BookReviewButtons({ bookId, status }: { bookId: string; status: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setErr(null);
      const r = await fn();
      if (!r.ok) setErr(r.error ?? "Something went wrong.");
      else {
        setAsking(false);
        router.refresh();
      }
    });
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap gap-2">
        {status !== "published" && (
          <button type="button" disabled={pending} onClick={() => run(() => publishBook(bookId))} className="rounded-lg bg-qcm-teal px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60" data-testid="admin-publish">
            Publish
          </button>
        )}
        {status === "pending_review" && (
          <button type="button" disabled={pending} onClick={() => setAsking((a) => !a)} className="rounded-lg border border-qcm-line px-3 py-1.5 text-xs font-semibold text-foreground dark:border-white/15" data-testid="admin-reject">
            Ask for changes
          </button>
        )}
        {status === "published" && (
          <button type="button" disabled={pending} onClick={() => run(() => unpublishBook(bookId))} className="rounded-lg border border-qcm-line px-3 py-1.5 text-xs font-semibold text-foreground dark:border-white/15" data-testid="admin-unpublish">
            Take off the store
          </button>
        )}
      </div>
      {asking && (
        <form
          className="flex w-72 flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => rejectBook(bookId, reason));
          }}
        >
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} placeholder="What should the author change?" className="rounded-md border border-qcm-line bg-card p-2 text-sm dark:border-white/15" data-testid="reject-reason-input" />
          <button type="submit" disabled={pending} className="self-end rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white" data-testid="reject-send">Send</button>
        </form>
      )}
      {err && <p role="alert" className="text-xs text-red-700">{err}</p>}
    </div>
  );
}
