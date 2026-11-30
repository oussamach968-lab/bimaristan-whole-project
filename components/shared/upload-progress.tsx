"use client";

import { Loader2, WifiOff } from "lucide-react";

import { T } from "@/components/i18n/lang-provider";
import type { UploadProgress } from "@/lib/resumable-upload";

const mb = (n: number) => (n / 1024 / 1024).toFixed(n >= 100 * 1024 * 1024 ? 0 : 1);

/** "Uploading chapter.pdf — 23.4 / 61.0 MB (38%)", with a bar and a note when the connection drops. */
export function UploadProgressBar({ name, progress, index, count }: { name: string; progress: UploadProgress | null; index: number; count: number }) {
  const pct = progress && progress.total > 0 ? Math.floor((progress.sent / progress.total) * 100) : 0;
  return (
    <div className="mt-3 rounded-lg border border-qcm-line bg-qcm-tintbg/50 p-3 dark:border-white/10 dark:bg-white/5" data-testid="upload-progress" role="status">
      <p className="flex items-center gap-2 text-sm font-medium text-foreground">
        <Loader2 className="size-4 shrink-0 animate-spin text-qcm-blue" aria-hidden />
        <span className="min-w-0 truncate">
          {count > 1 && <span className="text-qcm-muted">({index}/{count}) </span>}
          {name}
        </span>
        <span className="ml-auto shrink-0 tabular-nums text-qcm-muted" data-testid="upload-pct">{pct}%</span>
      </p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
        <div className="h-full rounded-full bg-qcm-blue transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1 flex items-center gap-1.5 text-xs text-qcm-muted dark:text-muted-foreground">
        {progress ? `${mb(progress.sent)} / ${mb(progress.total)} MB` : null}
        {progress?.retrying && (
          <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300" data-testid="upload-retrying">
            <WifiOff className="size-3.5" aria-hidden /> <T>Connection lost, trying again… (nothing already sent is lost)</T>
          </span>
        )}
      </p>
      <p className="mt-1 text-xs text-qcm-muted dark:text-muted-foreground"><T>Keep this page open until it reaches 100%. If it stops, choose the same file again: it continues where it stopped.</T></p>
    </div>
  );
}
