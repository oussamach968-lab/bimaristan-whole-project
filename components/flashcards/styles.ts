/** Shared class names for the flashcards screens (same look as the exam admin forms). */
export const card = "hairline min-w-0 rounded-card border bg-card p-5 shadow-card sm:p-6";
export const heading = "text-base font-medium text-ink dark:text-foreground sm:text-lg";
export const muted = "text-sm text-qcm-muted dark:text-muted-foreground";
export const input =
  "h-10 w-full rounded-btn border border-qcm-line bg-card px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60 dark:border-white/15 dark:text-foreground";
export const textarea =
  "w-full rounded-btn border border-qcm-line bg-card px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:border-white/15 dark:text-foreground";
export const btn =
  "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-btn bg-primary px-4 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60";
export const btnGhost =
  "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-btn border border-qcm-line px-4 text-sm font-medium text-ink hover:bg-tint disabled:opacity-60 dark:border-white/15 dark:text-foreground";
export const btnSmall =
  "inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-btn border border-qcm-line px-3 text-xs font-medium text-ink hover:bg-tint disabled:opacity-60 dark:border-white/15 dark:text-foreground";

/** Colour of a level, used for chips and rating buttons. Never the only signal: the word is always shown too. */
export const levelTone = {
  hard: "border-red-300 bg-red-50 text-red-800 dark:border-red-400/40 dark:bg-red-500/10 dark:text-red-200",
  medium: "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-400/40 dark:bg-amber-500/10 dark:text-amber-200",
  easy: "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-500/10 dark:text-emerald-200",
  new: "border-qcm-line bg-black/[0.04] text-qcm-muted dark:border-white/15 dark:bg-white/[0.06] dark:text-muted-foreground",
} as const;
