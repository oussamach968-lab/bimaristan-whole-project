import { createClient } from "@/lib/supabase/server";

type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
async function rpc(): Promise<Rpc> {
  const supabase = await createClient();
  return (supabase as unknown as { rpc: Rpc }).rpc.bind(supabase);
}

export type RevenueRow = {
  universityKey: string;
  universityName: string;
  activeStudents: number;
  activeSubs: number;
  expiring30d: number;
  nextExpiry: string | null;
  lastExpiry: string | null;
  active1month: number;
  active6months: number;
  active1year: number;
  activeOther: number;
  paidCount: number;
  gross: number;
  refunded: number;
  net: number;
  walletCount: number;
  walletAmount: number;
  cardCount: number;
  cardAmount: number;
  freeCount: number;
  manualCount: number;
  manualAmount: number;
};

export type SubRow = {
  subId: string;
  userId: string;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  universityName: string;
  facultyName: string | null;
  yearLabel: string | null;
  duration: string | null;
  amount: number;
  refunded: number;
  method: string;
  status: string;
  startsAt: string | null;
  expiresAt: string | null;
  daysLeft: number | null;
  totalCount: number;
};

export type ReportFilters = {
  from: string | null; // YYYY-MM-DD
  to: string | null;
  university: string | null;
  status: string | null; // active | expired | canceled
  method: string | null; // wallet | card | baridimob_ccp | book_token | free
  endingDays: number | null;
};

const n = (v: unknown) => Number(v ?? 0) || 0;

export async function getRevenueSummary(
  from: string | null,
  to: string | null
): Promise<{ ok: true; rows: RevenueRow[] } | { ok: false; error: string }> {
  const call = await rpc();
  const { data, error } = await call("admin_revenue_summary", { p_from: from, p_to: to });
  if (error) return { ok: false, error: error.message };
  const rows = ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    universityKey: String(r.university_key),
    universityName: String(r.university_name ?? "—"),
    activeStudents: n(r.active_students),
    activeSubs: n(r.active_subs),
    expiring30d: n(r.expiring_30d),
    nextExpiry: (r.next_expiry as string) ?? null,
    lastExpiry: (r.last_expiry as string) ?? null,
    active1month: n(r.active_1month),
    active6months: n(r.active_6months),
    active1year: n(r.active_1year),
    activeOther: n(r.active_other),
    paidCount: n(r.paid_count),
    gross: n(r.gross),
    refunded: n(r.refunded),
    net: n(r.net),
    walletCount: n(r.wallet_count),
    walletAmount: n(r.wallet_amount),
    cardCount: n(r.card_count),
    cardAmount: n(r.card_amount),
    freeCount: n(r.free_count),
    manualCount: n(r.manual_count),
    manualAmount: n(r.manual_amount),
  }));
  return { ok: true, rows };
}

export async function getSubscriptionRows(
  f: ReportFilters,
  limit: number,
  offset: number
): Promise<{ ok: true; rows: SubRow[]; total: number } | { ok: false; error: string }> {
  const call = await rpc();
  const { data, error } = await call("admin_subscription_report", {
    p_university: f.university,
    p_status: f.status,
    p_method: f.method,
    p_from: f.from,
    p_to: f.to,
    p_ending_days: f.endingDays,
    p_limit: limit,
    p_offset: offset,
  });
  if (error) return { ok: false, error: error.message };
  const list = (data ?? []) as Record<string, unknown>[];
  const rows: SubRow[] = list.map((r) => ({
    subId: String(r.sub_id),
    userId: String(r.user_id),
    fullName: (r.full_name as string) ?? null,
    email: (r.email as string) ?? null,
    phone: (r.phone as string) ?? null,
    universityName: String(r.university_name ?? "—"),
    facultyName: (r.faculty_name as string) ?? null,
    yearLabel: (r.year_label as string) ?? null,
    duration: (r.duration as string) ?? null,
    amount: n(r.amount),
    refunded: n(r.refunded),
    method: String(r.method),
    status: String(r.status),
    startsAt: (r.starts_at as string) ?? null,
    expiresAt: (r.expires_at as string) ?? null,
    daysLeft: r.days_left === null || r.days_left === undefined ? null : n(r.days_left),
    totalCount: n(r.total_count),
  }));
  return { ok: true, rows, total: rows[0]?.totalCount ?? 0 };
}

/* ---------- reading the filters from the URL (whitelisted) ---------- */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function parseFilters(sp: Record<string, string | string[] | undefined>): ReportFilters & { page: number } {
  const d = (k: string) => {
    const v = first(sp[k]);
    return v && DATE_RE.test(v) && !Number.isNaN(Date.parse(v)) ? v : null;
  };
  const oneOf = (k: string, allowed: string[]) => {
    const v = first(sp[k]);
    return v && allowed.includes(v) ? v : null;
  };
  const ending = Number(first(sp.ending));
  const page = Math.max(1, Math.min(10000, Math.floor(Number(first(sp.page))) || 1));
  const uni = first(sp.university);
  return {
    from: d("from"),
    to: d("to"),
    university: uni && /^[A-Za-z0-9:_-]{1,80}$/.test(uni) ? uni : null,
    status: oneOf("status", ["active", "expired", "canceled"]),
    method: oneOf("method", ["wallet", "card", "baridimob_ccp", "book_token", "free"]),
    endingDays: [7, 14, 30, 60, 90].includes(ending) ? ending : null,
    page,
  };
}

export function filtersToQuery(f: Partial<ReportFilters> & { page?: number }, extra: Record<string, string> = {}): string {
  const p = new URLSearchParams();
  if (f.from) p.set("from", f.from);
  if (f.to) p.set("to", f.to);
  if (f.university) p.set("university", f.university);
  if (f.status) p.set("status", f.status);
  if (f.method) p.set("method", f.method);
  if (f.endingDays) p.set("ending", String(f.endingDays));
  if (f.page && f.page > 1) p.set("page", String(f.page));
  for (const [k, v] of Object.entries(extra)) p.set(k, v);
  return p.toString();
}
