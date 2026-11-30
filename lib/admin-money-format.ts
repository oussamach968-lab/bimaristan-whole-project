/** Shared labels/formatting for the admin students + revenue pages (server and client safe). */

export const METHOD_LABEL: Record<string, string> = {
  wallet: "Wallet",
  card: "Card",
  book_token: "Book code",
  free: "Free (grant)",
  baridimob_ccp: "BaridiMob / CCP",
};

export const DURATION_LABEL: Record<string, string> = {
  "1month": "1 month",
  "6months": "6 months",
  "1year": "1 year",
};

export const STATUS_LABEL: Record<string, string> = {
  active: "Active",
  expired: "Expired",
  canceled: "Canceled",
  pending: "Pending",
};

export function methodLabel(m: string | null | undefined): string {
  return (m && METHOD_LABEL[m]) || "—";
}
export function durationLabel(d: string | null | undefined): string {
  return (d && DURATION_LABEL[d]) || "Custom";
}

/** 12,500 DZD  (fixed locale so server and browser always print the same thing). */
export function dzd(n: number | string | null | undefined): string {
  const v = Number(n ?? 0);
  return `${(Number.isFinite(v) ? v : 0).toLocaleString("en-US", { maximumFractionDigits: 2 })} DZD`;
}

/** 2026-10-23 (UTC) or "—". */
export function dateOnly(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toISOString().slice(0, 10);
}

/** Plain-language reason for an admin-page load failure (admin-only pages). */
export function loadErrorHint(message: string): string {
  const m = message || "";
  if (/could not find the function|schema cache|does not exist|PGRST202|42883/i.test(m)) {
    return "The database update (0044_admin_students_revenue.sql) has not been run yet in Supabase. Run it once in the SQL editor, then reload.";
  }
  return `Database said: ${m.slice(0, 300)}`;
}
