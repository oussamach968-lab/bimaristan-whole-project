"use client";

import { cn } from "@/lib/utils";

/** Same FR / EN switch as the QCM session (kept separate so the tested session screen stays untouched). */
export const LANG_KEY = "bimaristan:qcm-lang";

export function LangToggle({ en, onChange }: { en: boolean; onChange: (en: boolean) => void }) {
  const seg = (active: boolean) =>
    cn(
      "px-3 py-1 text-xs font-bold transition-colors",
      active
        ? "bg-black text-white dark:bg-foreground dark:text-background"
        : "text-qcm-muted hover:bg-black/5 dark:text-muted-foreground dark:hover:bg-white/10"
    );
  return (
    <div role="group" aria-label="Question language" className="inline-flex overflow-hidden rounded-full border border-qcm-line dark:border-white/20">
      <button type="button" aria-pressed={!en} onClick={() => onChange(false)} className={seg(!en)}>
        FR
      </button>
      <button type="button" aria-pressed={en} onClick={() => onChange(true)} className={seg(en)}>
        EN
      </button>
    </div>
  );
}
