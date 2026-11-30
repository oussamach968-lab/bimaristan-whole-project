"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { submitBook, unpublishBook } from "./actions";

const LABEL: Record<string, string> = { draft: "Draft", pending_review: "Waiting for review", published: "Published", archived: "Archived" };

/** Status + "send for review" / "publish" / "take off the store". */
export function PublishPanel({ bookId, status, rejectReason, autoPublish, slug }: { bookId: string; status: string; rejectReason: string | null; autoPublish: boolean; slug: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const go = (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) =>
    start(async () => {
      setMsg(null);
      const r = await fn();
      setMsg(r.ok ? { ok: true, text: ok } : { ok: false, text: r.error ?? "Something went wrong." });
      router.refresh();
    });
  return (
    <section className="rounded-xl border border-qcm-line bg-card p-6 dark:border-white/10" data-testid="publish-panel">
      <p className="text-sm font-semibold text-foreground">
        Status: <span data-testid="book-status">{LABEL[status] ?? status}</span>
      </p>
      {rejectReason && status === "draft" && (
        <p className="mt-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200" data-testid="reject-reason">
          Changes asked by the reviewer: {rejectReason}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {(status === "draft" || status === "archived") && (
          <button type="button" disabled={pending} onClick={() => go(() => submitBook(bookId), autoPublish ? "Published." : "Sent for review.")} className="rounded-lg bg-qcm-teal px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" data-testid="book-submit">
            {autoPublish ? "Publish" : "Send for review"}
          </button>
        )}
        {(status === "published" || status === "pending_review") && (
          <button type="button" disabled={pending} onClick={() => go(() => unpublishBook(bookId), "Back to draft.")} className="rounded-lg border border-qcm-line px-4 py-2 text-sm font-semibold text-foreground disabled:opacity-60 dark:border-white/15" data-testid="book-unpublish">
            {status === "published" ? "Take off the store" : "Cancel the review"}
          </button>
        )}
        <a href={`/dashboard/books/${slug}`} className="rounded-lg border border-qcm-line px-4 py-2 text-sm font-semibold text-foreground dark:border-white/15">
          See the book page
        </a>
      </div>
      <p className="mt-2 text-xs text-qcm-muted dark:text-muted-foreground">
        A book needs a cover and at least one chapter. Students who bought it keep reading it even if you take it off the store.
      </p>
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`mt-3 text-sm ${msg.ok ? "text-qcm-teal" : "text-red-700 dark:text-red-300"}`} data-testid="publish-msg">
          {msg.text}
        </p>
      )}
    </section>
  );
}
