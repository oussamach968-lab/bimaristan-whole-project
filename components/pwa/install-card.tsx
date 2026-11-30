"use client";

import { Download, Share, SquarePlus } from "lucide-react";

import { useInstall } from "@/components/pwa/use-install";

import { T } from "@/components/i18n/lang-provider";
/** Settings section: install Bimaristan as an app on this device. */
export function InstallCard() {
  const { installed, canPrompt, ios, install } = useInstall();
  if (installed) {
    return (
      <section className="rounded-xl border border-qcm-line bg-card p-6 dark:border-white/10" data-testid="install-card">
        <h2 className="text-lg font-semibold text-foreground"><T>Bimaristan app</T></h2>
        <p className="mt-2 text-sm text-qcm-muted dark:text-foreground/60"><T>You&apos;re using the installed app.</T></p>
      </section>
    );
  }
  if (!canPrompt && !ios) return null;
  return (
    <section className="rounded-xl border border-qcm-line bg-card p-6 dark:border-white/10" data-testid="install-card">
      <h2 className="text-lg font-semibold text-foreground"><T>Install the Bimaristan app</T></h2>
      <p className="mt-2 text-sm text-qcm-muted dark:text-foreground/60">
        <T>Open Bimaristan like any other app, on your phone or computer: full screen, with its own icon, and offline mode for your books and MCQs.</T>
      </p>
      {canPrompt ? (
        <button
          type="button"
          onClick={install}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white hover:bg-qcm-blue/90"
          data-testid="install-btn"
        >
          <Download className="size-4" aria-hidden /> <T>Install app</T>
        </button>
      ) : (
        <ol className="mt-4 space-y-2 text-sm text-foreground" data-testid="install-ios">
          <li className="flex items-center gap-2">
            <Share className="size-4 shrink-0 text-qcm-blue" aria-hidden /> <T>Tap the </T><strong><T>Share</T></strong> <T>button in Safari.</T>
          </li>
          <li className="flex items-center gap-2">
            <SquarePlus className="size-4 shrink-0 text-qcm-blue" aria-hidden /> <T>Choose </T><strong><T>Add to Home Screen</T></strong>.
          </li>
        </ol>
      )}
    </section>
  );
}
