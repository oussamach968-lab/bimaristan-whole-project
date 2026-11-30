"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, MessageSquareWarning, X } from "lucide-react";

import { reportQuestion } from "@/app/(app)/dashboard/qcm/flag-actions";
import { FLAG_REASONS } from "@/lib/question-flag-types";

import { T, useT } from "@/components/i18n/lang-provider";
/**
 * "Flag this question": the student says what is wrong, the admins get it in
 * their Question reports list.
 */
export function FlagQuestion({ questionId, className = "" }: { questionId: string; className?: string }) {
  const tUi = useT();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (!reason) return setError("Choose what is wrong with the question.");
    if (reason === "other" && !message.trim()) return setError("Please describe the problem.");
    setBusy(true);
    try {
      const res = await reportQuestion(questionId, reason, message);
      if (!res.ok) setError(res.error);
      else {
        setDone(res.updated ? "Your report was updated. Thank you!" : "Thank you! The team will check this question.");
        setOpen(false);
        setReason("");
        setMessage("");
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={className} data-testid="flag-question">
      {!open ? (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setDone(null);
              setOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-qcm-line px-3 py-1.5 text-xs font-medium text-qcm-muted hover:border-amber-500 hover:text-amber-700 dark:border-white/15 dark:text-muted-foreground dark:hover:text-amber-300"
            data-testid="flag-open"
          >
            <MessageSquareWarning className="size-3.5" aria-hidden /> <T>Flag this question</T>
          </button>
          {done ? (
            <span role="status" className="inline-flex items-center gap-1 text-xs font-medium text-qcm-teal" data-testid="flag-done">
              <CheckCircle2 className="size-3.5" aria-hidden /> <T>{done}</T>
            </span>
          ) : null}
        </div>
      ) : (
        <form onSubmit={send} className="rounded-xl border border-amber-400/50 bg-amber-50/60 p-3 dark:border-amber-400/30 dark:bg-amber-500/5" data-testid="flag-form">
          <div className="mb-2 flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
              <MessageSquareWarning className="size-3.5" aria-hidden /> <T>What is wrong with this question?</T>
            </p>
            <button type="button" aria-label={tUi("Close")} onClick={() => setOpen(false)} className="text-qcm-muted hover:text-foreground dark:text-muted-foreground">
              <X className="size-4" />
            </button>
          </div>
          <fieldset className="space-y-1.5">
            <legend className="sr-only"><T>Problem type</T></legend>
            {FLAG_REASONS.map((r) => (
              <label key={r.value} className="flex cursor-pointer items-start gap-2 text-sm text-foreground">
                <input type="radio" name={`flag-${questionId}`} value={r.value} checked={reason === r.value} onChange={() => { setReason(r.value); setError(null); }} className="mt-1" />
                <span><T>{r.label}</T></span>
              </label>
            ))}
          </fieldset>
          <label className="mt-3 block text-xs font-medium text-foreground">
            <T>Details </T>{reason === "other" ? <T>{"(required)"}</T> : <T>{"(optional)"}</T>}
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={3}
              maxLength={1000}
              placeholder={tUi("For example: the correct answer should be C because…")}
              className="mt-1 w-full rounded-lg border border-qcm-line bg-card p-2 text-sm text-foreground outline-none focus:border-qcm-blue dark:border-white/15"
              data-testid="flag-message"
            />
          </label>
          {error ? (
            <p role="alert" className="mt-2 text-xs font-medium text-destructive" data-testid="flag-error">
              <T>{error}</T>
            </p>
          ) : null}
          <div className="mt-3 flex gap-2">
            <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60" data-testid="flag-send">
              {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null} <T>Send report</T>
            </button>
            <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-qcm-line px-4 py-1.5 text-xs font-medium text-foreground dark:border-white/15">
              <T>Cancel</T>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
