"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Download, Loader2, RotateCcw } from "lucide-react";

import { allowRetake } from "@/app/(app)/dashboard/admin/exams/actions";
import { ATTEMPT_LABEL, formatWhen } from "@/lib/exam-format";
import type { AdminResultRow } from "@/lib/exam-types";

const btnGhost =
  "inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-btn border border-qcm-line px-3 text-sm font-medium text-ink hover:bg-tint disabled:opacity-60 dark:border-white/15 dark:text-foreground";

function csvCell(v: unknown): string {
  const s = v == null ? "" : String(v);
  // Neutralise spreadsheet formulas in names/emails.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function ResultsTable({ examId, title, rows }: { examId: string; title: string; rows: AdminResultRow[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function retake(userId: string) {
    setError(null);
    setBusyId(userId);
    start(async () => {
      const r = await allowRetake(examId, userId);
      if (!r.ok) setError(r.error);
      else router.refresh();
      setBusyId(null);
    });
  }

  function download() {
    const head = ["Name", "Email", "Attempt", "Status", "Started", "Submitted", "Score %", "Fully correct", "Partially correct", "Wrong (older attempts: not fully correct)", "Unanswered", "Questions"];
    const lines = [head.map(csvCell).join(",")];
    for (const r of rows) {
      lines.push(
        [r.name, r.email, r.attemptNo, ATTEMPT_LABEL[r.status], formatWhen(r.startedAt), formatWhen(r.submittedAt), r.score, r.correctCount, r.partialCount, r.incorrectCount, r.unansweredCount, r.questionCount]
          .map(csvCell)
          .join(",")
      );
    }
    const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.replace(/[^\w-]+/g, "_").slice(0, 60) || "exam"}-results.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (rows.length === 0) {
    return (
      <p className="rounded-card border border-dashed border-qcm-line p-6 text-center text-sm text-qcm-muted dark:border-white/15 dark:text-muted-foreground">
        Nobody has started this exam yet.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-qcm-muted dark:text-muted-foreground">
          Scores are shown to admins as soon as an attempt ends, whatever the student release setting is.
        </p>
        <button type="button" className={btnGhost} onClick={download}>
          <Download className="size-4" aria-hidden /> Download CSV
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-qcm-danger">
          {error}
        </p>
      ) : null}
      <div className="overflow-x-auto rounded-card border border-qcm-line dark:border-white/15">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-tint text-xs uppercase tracking-wide text-qcm-muted dark:text-muted-foreground">
            <tr>
              <th className="p-3 font-medium">Student</th>
              <th className="p-3 font-medium">Attempt</th>
              <th className="p-3 font-medium">Status</th>
              <th className="p-3 font-medium">Started</th>
              <th className="p-3 text-right font-medium">Score</th>
              <th className="p-3 text-right font-medium" title="Fully correct / partially correct / wrong / unanswered">✓ / ◐ / ✗ / –</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-qcm-line/60 dark:divide-white/10">
            {rows.map((r) => (
              <tr key={r.attemptId} className="text-ink dark:text-foreground">
                <td className="p-3">
                  <p className="font-medium">{r.name}</p>
                  <p className="text-xs text-qcm-muted dark:text-muted-foreground">{r.email}</p>
                </td>
                <td className="p-3">#{r.attemptNo}</td>
                <td className="p-3">{ATTEMPT_LABEL[r.status]}</td>
                <td className="p-3">{formatWhen(r.startedAt)}</td>
                <td className="p-3 text-right tabular-nums">{r.score != null ? `${r.score}%` : "—"}</td>
                <td className="p-3 text-right tabular-nums">
                  {r.correctCount != null
                    ? `${r.correctCount} / ${r.partialCount ?? "—"} / ${r.incorrectCount} / ${r.unansweredCount}`
                    : "—"}
                </td>
                <td className="p-3 text-right">
                  {r.status !== "in_progress" ? (
                    <button type="button" className={btnGhost} disabled={pending} onClick={() => retake(r.userId)} title="Give this student one more attempt">
                      {busyId === r.userId ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <RotateCcw className="size-4" aria-hidden />}
                      Allow another attempt
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
