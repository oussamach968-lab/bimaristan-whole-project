"use client";

import { Download, Monitor } from "lucide-react";

import { useInstall } from "@/components/pwa/use-install";
import { T } from "@/components/i18n/lang-provider";
import { cn } from "@/lib/utils";

/**
 * On a computer, in a normal browser tab: offline mode needs the installed app.
 * Shows the install button when the browser offers it, or how to install otherwise.
 */
export function OfflineInstallHint({ what, className, compact }: { what: "books" | "mcqs"; className?: string; compact?: boolean }) {
  const { canPrompt, install } = useInstall();
  if (compact) {
    return (
      <p className={cn("flex flex-wrap items-center gap-2 text-xs", className)} data-testid="offline-install-hint">
        <Monitor className="size-3.5 shrink-0" aria-hidden />
        <span><T>To save chapters offline on this computer, install the Bimaristan app and open the book there.</T></span>
        {canPrompt && (
          <button type="button" onClick={() => void install()} className="inline-flex items-center gap-1 rounded-full border border-current px-2.5 py-0.5 font-semibold" data-testid="offline-install-btn">
            <Download className="size-3" aria-hidden /> <T>Install the app</T>
          </button>
        )}
      </p>
    );
  }
  return (
    <div className={cn("rounded-2xl border border-qcm-line bg-card p-6 text-center dark:border-white/10", className)} data-testid="offline-install-hint">
      <Monitor className="mx-auto size-10 text-qcm-blue" aria-hidden />
      <p className="mt-3 font-semibold text-foreground">
        {what === "books" ? <T>Read your books offline on this computer</T> : <T>Practise MCQs offline on this computer</T>}
      </p>
      <p className="mt-2 text-sm text-qcm-muted dark:text-foreground/70">
        <T>Offline mode works in the Bimaristan app. Install it on this computer, open it, and download from there. It also works on your phone.</T>
      </p>
      {canPrompt ? (
        <button type="button" onClick={() => void install()} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white hover:bg-qcm-blue/90" data-testid="offline-install-btn">
          <Download className="size-4" aria-hidden /> <T>Install the app</T>
        </button>
      ) : (
        <p className="mt-4 text-xs text-qcm-muted dark:text-foreground/60" data-testid="offline-install-how">
          <T>In Chrome or Edge: click the install icon at the right of the address bar (or menu ⋮ → “Install Bimaristan”).</T>
        </p>
      )}
    </div>
  );
}
