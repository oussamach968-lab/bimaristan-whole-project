/** Turn a percentage (0–100) into a mark out of 20, one decimal at most: 72.5 -> "14.5", 80 -> "16". */
export function toTwenty(pct: number | null | undefined): string {
  const n = Number(pct);
  if (!Number.isFinite(n)) return "—";
  const v = Math.round((Math.min(100, Math.max(0, n)) / 5) * 10) / 10;
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

/** Time spent: "05:09" under an hour, "1:05:09" above. */
export function formatElapsed(totalSeconds: number): string {
  const t = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
