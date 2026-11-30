import { createClient } from "@/lib/supabase/server";

type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
async function rpc(): Promise<Rpc> {
  const supabase = await createClient();
  return (supabase as unknown as { rpc: Rpc }).rpc.bind(supabase);
}

export type StudentHit = {
  id: string;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  role: string;
  status: string;
  createdAt: string | null;
  walletBalance: number;
  activeSubs: number;
};

export async function searchStudents(q: string): Promise<{ ok: true; rows: StudentHit[] } | { ok: false; error: string }> {
  const call = await rpc();
  const { data, error } = await call("admin_search_students", { p_q: q.slice(0, 80), p_limit: 25 });
  if (error) return { ok: false, error: error.message };
  const rows = ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    id: String(r.id),
    fullName: (r.full_name as string) ?? null,
    email: (r.email as string) ?? null,
    phone: (r.phone as string) ?? null,
    role: String(r.role),
    status: String(r.status),
    createdAt: (r.created_at as string) ?? null,
    walletBalance: Number(r.wallet_balance ?? 0),
    activeSubs: Number(r.active_subs ?? 0),
  }));
  return { ok: true, rows };
}

export type StudentSub = {
  subId: string;
  university: string;
  faculty: string | null;
  year: string | null;
  duration: string | null;
  amount: number;
  method: string;
  status: string;
  rawStatus: string;
  startsAt: string | null;
  expiresAt: string | null;
  refunded: number;
  hasPlan: boolean;
};

export type StudentTxn = {
  id: string;
  type: string;
  amount: number;
  balanceAfter: number | null;
  description: string | null;
  createdAt: string;
};

export type StudentAudit = {
  id: string;
  action: string;
  admin: string;
  createdAt: string;
  details: Record<string, unknown>;
};

export type StudentDetail = {
  viewerRole: "admin" | "super_admin";
  profile: {
    id: string;
    fullName: string | null;
    email: string | null;
    phone: string | null;
    role: string;
    status: string;
    createdAt: string | null;
    university: string | null;
    discipline: string | null;
    year: string | null;
  };
  wallet: { balance: number; currency: string; status: string } | null;
  subscriptions: StudentSub[];
  transactions: StudentTxn[];
  audit: StudentAudit[];
};

export async function getStudentDetail(id: string): Promise<{ ok: true; data: StudentDetail } | { ok: false; error: string }> {
  const call = await rpc();
  const { data, error } = await call("admin_student_detail", { p_user: id });
  if (error) return { ok: false, error: error.message };
  const d = data as Record<string, unknown> | null;
  if (!d || d.ok !== true) return { ok: false, error: String((d as { error?: string } | null)?.error ?? "Student not found.") };
  const p = d.profile as Record<string, unknown>;
  const w = d.wallet as Record<string, unknown> | null;
  return {
    ok: true,
    data: {
      viewerRole: d.viewer_role === "super_admin" ? "super_admin" : "admin",
      profile: {
        id: String(p.id),
        fullName: (p.full_name as string) ?? null,
        email: (p.email as string) ?? null,
        phone: (p.phone as string) ?? null,
        role: String(p.role),
        status: String(p.status),
        createdAt: (p.created_at as string) ?? null,
        university: (p.university as string) ?? null,
        discipline: (p.discipline as string) ?? null,
        year: (p.year as string) ?? null,
      },
      wallet: w ? { balance: Number(w.balance ?? 0), currency: String(w.currency ?? "DZD"), status: String(w.status ?? "active") } : null,
      subscriptions: ((d.subscriptions ?? []) as Record<string, unknown>[]).map((s) => ({
        subId: String(s.sub_id),
        university: String(s.university ?? "—"),
        faculty: (s.faculty as string) ?? null,
        year: (s.year as string) ?? null,
        duration: (s.duration as string) ?? null,
        amount: Number(s.amount ?? 0),
        method: String(s.method),
        status: String(s.status),
        rawStatus: String(s.raw_status),
        startsAt: (s.starts_at as string) ?? null,
        expiresAt: (s.expires_at as string) ?? null,
        refunded: Number(s.refunded ?? 0),
        hasPlan: Boolean(s.has_plan),
      })),
      transactions: ((d.transactions ?? []) as Record<string, unknown>[]).map((t) => ({
        id: String(t.id),
        type: String(t.type),
        amount: Number(t.amount ?? 0),
        balanceAfter: t.balance_after === null || t.balance_after === undefined ? null : Number(t.balance_after),
        description: (t.description as string) ?? null,
        createdAt: String(t.created_at),
      })),
      audit: ((d.audit ?? []) as Record<string, unknown>[]).map((a) => ({
        id: String(a.id),
        action: String(a.action),
        admin: String(a.admin ?? "Admin"),
        createdAt: String(a.created_at),
        details: (a.details as Record<string, unknown>) ?? {},
      })),
    },
  };
}

export type PlanOption = { id: string; label: string };

/** Active plans, labelled "University · Year · 6 months · 7,000 DZD" (for the plan picker). */
export async function getPlanOptions(): Promise<PlanOption[]> {
  const supabase = await createClient();
  const db = supabase as unknown as {
    from: (t: string) => { select: (c: string) => PromiseLike<{ data: unknown }> };
  };
  const [plans, faculties, years] = await Promise.all([
    db.from("qcm_plans").select("id, faculty_id, year_id, duration, price, is_active"),
    db.from("qcm_faculties").select("id, name"),
    db.from("qcm_years").select("id, label"),
  ]);
  const fm = new Map(((faculties.data ?? []) as { id: string; name: string }[]).map((f) => [f.id, f.name]));
  const ym = new Map(((years.data ?? []) as { id: string; label: string }[]).map((y) => [y.id, y.label]));
  const dur: Record<string, string> = { "1month": "1 month", "6months": "6 months", "1year": "1 year" };
  return ((plans.data ?? []) as { id: string; faculty_id: string; year_id: string; duration: string; price: number | string; is_active: boolean }[])
    .filter((p) => p.is_active)
    .map((p) => ({
      id: p.id,
      label: `${fm.get(p.faculty_id) ?? "?"} · ${ym.get(p.year_id) ?? "?"} · ${dur[p.duration] ?? p.duration} · ${Number(p.price).toLocaleString("en-US")} DZD`,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}
