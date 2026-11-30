/** Shared, browser-safe helpers for lesson materials. */

export const MAX_PDF_MB = 50;

/** "12.4 MB" */
export function prettySize(n: number | null | undefined): string {
  if (!n || n <= 0) return "";
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export const LETTERS = ["A", "B", "C", "D", "E"];
