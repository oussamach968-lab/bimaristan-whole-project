"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Download, X } from "lucide-react";

import { useInstall } from "@/components/pwa/use-install";

import { T, useT } from "@/components/i18n/lang-provider";
const KEY = "bimaristan-install-dismissed";
const HIDE_DAYS = 30;

/** A small phone-only nudge on the dashboard home: "Install the app". */
export function InstallBanner() {
  const tUi = useT();
  const pathname = usePathname();
  const { installed, canPrompt, install } = useInstall();
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    try {
      const t = Number(localStorage.getItem(KEY));
      setHidden(Number.isFinite(t) && t > 0 && Date.now() - t < HIDE_DAYS * 86400000);
    } catch {
      setHidden(false);
    }
  }, []);

  if (pathname !== "/dashboard" || installed || !canPrompt || hidden) return null;

  function dismiss() {
    setHidden(true);
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="mb-5 flex items-center gap-3 rounded-xl border border-qcm-blue/30 bg-qcm-tintbg p-3 sm:hidden dark:bg-white/5" data-testid="install-banner">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-qcm-blue text-white">
        <Download className="size-[18px]" aria-hidden />
      </span>
      <p className="min-w-0 flex-1 text-sm text-foreground"><T>Install Bimaristan on your phone for quick access.</T></p>
      <button type="button" onClick={install} className="shrink-0 rounded-lg bg-qcm-blue px-3.5 py-2 text-sm font-semibold text-white">
        <T>Install</T>
      </button>
      <button type="button" onClick={dismiss} aria-label={tUi("Dismiss")} className="shrink-0 rounded-md p-1 text-qcm-muted hover:bg-black/5 dark:hover:bg-white/10">
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
