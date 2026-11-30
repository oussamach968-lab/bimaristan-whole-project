import type { AttemptStatus, ExamPhase, ExamStatus } from "@/lib/exam-types";

const TZ = "Africa/Algiers"; // UTC+1 all year, no daylight saving

/** "12 Nov 2026, 14:30" in Algeria time. */
export function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** 3725 -> "1:02:05", 125 -> "02:05" */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Value for <input type="datetime-local"> showing Algeria time. */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
}

/** "2026-11-12T14:30" (Algeria time) -> ISO string, or null when empty/invalid. */
export function fromLocalInput(v: string | null | undefined): string | null {
  if (!v || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return null;
  const d = new Date(`${v}:00+01:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export const PHASE_LABEL: Record<ExamPhase, string> = {
  upcoming: "Opens soon",
  open: "Open now",
  ended: "Ended",
  closed: "Closed",
};

export const STATUS_LABEL: Record<ExamStatus, string> = {
  draft: "Draft",
  published: "Published",
  closed: "Closed",
  archived: "Archived",
};

export const ATTEMPT_LABEL: Record<AttemptStatus, string> = {
  in_progress: "In progress",
  submitted: "Submitted",
  expired: "Time ran out",
};

/**
 * Explanations are written by staff and may contain light formatting. Keep only
 * a short list of harmless tags and drop every attribute, so nothing can run.
 */
const ALLOWED = new Set(["b", "i", "u", "strong", "em", "br", "p", "ul", "ol", "li", "sub", "sup"]);
export function sanitizeBasicHtml(input: string | null | undefined): string {
  if (!input) return "";
  return input.replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g, (m, tag: string) => {
    const t = tag.toLowerCase();
    if (!ALLOWED.has(t)) return "";
    if (t === "br") return "<br>";
    return m.startsWith("</") ? `</${t}>` : `<${t}>`;
  });
}
