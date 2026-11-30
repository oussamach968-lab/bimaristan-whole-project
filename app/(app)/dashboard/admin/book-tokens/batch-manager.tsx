"use client";

import { useState, useTransition, useCallback } from "react";
import { Download, Loader2, RefreshCw } from "lucide-react";

import { generateBookTokens, getBatchTokens, type BatchSummary } from "./actions";

type Faculty = { id: string; name: string };
type Year = { id: string; label: string; facultyId: string };

export function BatchManager({
  faculties,
  years,
  initialBatches,
  siteUrl,
}: {
  faculties: Faculty[];
  years: Year[];
  initialBatches: BatchSummary[];
  siteUrl: string;
}) {
  const [batches, setBatches] = useState(initialBatches);
  const [selectedFaculty, setSelectedFaculty] = useState(faculties[0]?.id ?? "");
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const filteredYears = years.filter((y) => y.facultyId === selectedFaculty);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setResult(null); setError(null);
    const fd = new FormData(e.currentTarget);
    fd.set("faculty_id", selectedFaculty);
    startTransition(async () => {
      const res = await generateBookTokens(fd);
      if (res.ok) {
        setResult(`✓ Generated ${res.count} tokens for "${res.batchName}"`);
        // Refresh batches.
        const { listBatches } = await import("./actions");
        setBatches(await listBatches());
      } else {
        setError(res.error);
      }
    });
  }

  const download = useCallback(async (b: BatchSummary) => {
    const tokens = await getBatchTokens(b.batchName, b.facultyId, b.yearId);
    const lines = ["Token URL,Status,Used At", ...tokens.map((t) =>
      `${siteUrl}/activate/${t.token},${t.status},${t.usedAt ?? ""}`)];
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${b.batchName.replace(/\s+/g, "_")}.csv`;
    a.click();
  }, [siteUrl]);

  return (
    <div className="grid gap-10 lg:grid-cols-[380px_1fr]">
      {/* Generator form */}
      <form onSubmit={submit} className="h-fit rounded-xl border border-qcm-line bg-card p-6 dark:border-white/10">
        <h2 className="text-lg font-semibold text-foreground">Generate new batch</h2>

        <label className="mt-4 block text-sm font-medium text-foreground">Batch name</label>
        <input name="batch_name" required placeholder="e.g. 2nd Year Medicine — Print Run 2026"
          className="mt-1.5 h-10 w-full rounded-lg border border-qcm-line bg-background px-3 text-sm dark:border-white/15" />

        <label className="mt-4 block text-sm font-medium text-foreground">Faculty</label>
        <select value={selectedFaculty} onChange={(e) => setSelectedFaculty(e.target.value)}
          className="mt-1.5 h-10 w-full rounded-lg border border-qcm-line bg-background px-3 text-sm dark:border-white/15">
          {faculties.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>

        <label className="mt-4 block text-sm font-medium text-foreground">Year</label>
        <select name="year_id" required
          className="mt-1.5 h-10 w-full rounded-lg border border-qcm-line bg-background px-3 text-sm dark:border-white/15">
          {filteredYears.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}
          {filteredYears.length === 0 && <option value="">No years for this faculty</option>}
        </select>

        <label className="mt-4 block text-sm font-medium text-foreground">Quantity (max 1000)</label>
        <input name="quantity" type="number" min={1} max={1000} defaultValue={100} required
          className="mt-1.5 h-10 w-full rounded-lg border border-qcm-line bg-background px-3 text-sm dark:border-white/15" />

        <p className="mt-3 text-xs text-qcm-muted dark:text-muted-foreground">
          Each token becomes a unique link → QR code → 7 days of QCM access.
        </p>

        {result && <p className="mt-3 text-sm font-medium text-qcm-teal">{result}</p>}
        {error && <p className="mt-3 text-sm font-medium text-destructive">{error}</p>}

        <button type="submit" disabled={pending}
          className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-qcm-blue py-3 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60">
          {pending ? <><Loader2 className="size-4 animate-spin" /> Generating…</> : "Generate tokens"}
        </button>
      </form>

      {/* Batch list */}
      <div>
        <h2 className="text-lg font-semibold text-foreground">Batches</h2>
        {batches.length === 0 ? (
          <p className="mt-4 text-sm text-qcm-muted dark:text-muted-foreground">No batches yet — generate your first one.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {batches.map((b) => (
              <li key={`${b.batchName}||${b.facultyId}||${b.yearId}`}
                className="flex items-center justify-between gap-4 rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-foreground">{b.batchName}</p>
                  <p className="text-sm text-qcm-muted dark:text-muted-foreground">{b.facultyName} · {b.yearLabel}</p>
                  <p className="text-xs text-qcm-muted dark:text-muted-foreground">
                    {b.used}/{b.total} used ·{" "}
                    <span className="font-medium text-foreground">{b.total - b.used} remaining</span>
                  </p>
                </div>
                <button onClick={() => download(b)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-qcm-line px-3 py-2 text-xs font-semibold text-foreground hover:border-qcm-blue hover:text-qcm-blue dark:border-white/15">
                  <Download className="size-3.5" /> Download CSV
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
