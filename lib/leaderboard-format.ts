const TZ = "Africa/Algiers";

/** "30 Nov 2026" for the LAST day of a period whose end timestamp is exclusive. */
export function lastDayLabel(endIso: string): string {
  const end = new Date(endIso);
  if (Number.isNaN(end.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: TZ,
  }).format(new Date(end.getTime() - 1));
}

/** "12 Oct 2026" */
export function shortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: TZ,
  }).format(d);
}

export function ordinal(rank: number): string {
  if (rank === 1) return "1st place";
  if (rank === 2) return "2nd place";
  if (rank === 3) return "3rd place";
  return `#${rank}`;
}
