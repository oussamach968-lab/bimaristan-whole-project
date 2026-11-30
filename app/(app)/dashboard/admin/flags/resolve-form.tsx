"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, X } from "lucide-react";

import { resolveFlags } from "./actions";

/** Close all open reports on one question, with an optional note. */
export function ResolveForm({ questionId }: { questionId: string }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<null | "resolved" | "dismissed">(null);
  const [error, setError] = useState<string | null>(null);

  async function go(status: "resolved" | "dismissed") {
    if (busy) return;
    setError(null);
    setBusy(status);
    try {
      const res = await resolveFlags(questionId, status, note);
      if (!res.ok) setError(res.error);
      else router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-3 border-t border-qcm-line pt-3 dark:border-white/10">
      <label className="block text-xs font-medium text-qcm-muted dark:text-foreground/60">
        Reply to the student (they get a notification with your name)
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
          placeholder="e.g. You were right, option B was wrong. I fixed it."
          className="mt-1 h-9 w-full rounded-lg border border-qcm-line bg-card px-3 text-sm text-foreground dark:border-white/15"
          data-testid="resolve-note"
        />
      </label>
      {error ? (
        <p role="alert" className="mt-2 text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={() => go("resolved")} disabled={!!busy} className="inline-flex items-center gap-1.5 rounded-lg bg-qcm-teal px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60" data-testid="resolve-btn">
          {busy === "resolved" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Check className="size-3.5" aria-hidden />} Mark as fixed
        </button>
        <button type="button" onClick={() => go("dismissed")} disabled={!!busy} className="inline-flex items-center gap-1.5 rounded-lg border border-qcm-line px-3 py-1.5 text-xs font-medium text-foreground hover:bg-black/5 disabled:opacity-60 dark:border-white/15 dark:hover:bg-white/5" data-testid="dismiss-btn">
          {busy === "dismissed" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <X className="size-3.5" aria-hidden />} No problem found
        </button>
      </div>
    </div>
  );
}
