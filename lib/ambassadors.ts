import "server-only";

import { adminDb } from "@/lib/manual-payments";

/**
 * Ambassadors: a student who brings subscribers.
 *  - link  /r/CODE  -> remembered in a cookie; at checkout the student "supports" him (8%)
 *  - code  typed in the box on the subscribe page (6%); a typed code wins over a link
 * The student's price never changes. The commission is added when the payment is
 * recorded (any payment method), once per payment.
 */
export const REF_COOKIE = "bm_ref";
export const ATTRIBUTION_DAYS = 30;

export type Ambassador = { user_id: string; code: string; link_pct: number; code_pct: number; active: boolean };
export const AMB_COLS = "user_id, code, link_pct, code_pct, active";

export const normalizeCode = (c: string | null | undefined) =>
  String(c ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
export const CODE_RE = /^[A-Z0-9_-]{3,20}$/;

export async function ambassadorByCode(code: string): Promise<(Ambassador & { name: string }) | null> {
  const c = normalizeCode(code);
  if (!CODE_RE.test(c)) return null;
  const db = adminDb();
  const { data } = await db.from("ambassadors").select(AMB_COLS).eq("code", c).eq("active", true).maybeSingle();
  const a = data as Ambassador | null;
  if (!a) return null;
  const { data: u } = await db.from("users").select("full_name, email, status").eq("id", a.user_id).maybeSingle();
  const user = u as { full_name: string | null; email: string | null; status: string } | null;
  if (!user || user.status !== "active") return null;
  return { ...a, link_pct: Number(a.link_pct), code_pct: Number(a.code_pct), name: user.full_name?.trim() || "Ambassador" };
}

export async function ambassadorOf(userId: string): Promise<Ambassador | null> {
  const { data } = await adminDb().from("ambassadors").select(AMB_COLS).eq("user_id", userId).maybeSingle();
  const a = data as Ambassador | null;
  return a ? { ...a, link_pct: Number(a.link_pct), code_pct: Number(a.code_pct) } : null;
}

/** Remember which ambassador this student supports (typed code, else the link cookie). */
export async function setAttribution(studentId: string, code: string | null, source: "link" | "code"): Promise<{ ok: true; name: string } | { ok: false; error: string }> {
  const a = code ? await ambassadorByCode(code) : null;
  if (!a) return { ok: false, error: "This ambassador code doesn't exist." };
  if (a.user_id === studentId) return { ok: false, error: "You can't use your own ambassador code." };
  await adminDb().from("ambassador_attributions").upsert({ student_id: studentId, ambassador_id: a.user_id, source, set_at: new Date().toISOString() }, { onConflict: "student_id" });
  return { ok: true, name: a.name };
}

const dzd = (n: number) => `${Math.round(n).toLocaleString("fr-DZ").replace(/ | /g, " ")} DA`;

/** Called once a subscription payment is recorded: credit the ambassador the student supports. */
export async function creditAmbassador(e: { paymentEventId: string; studentId: string; amount: number; title: string }): Promise<void> {
  try {
    if (!(e.amount > 0)) return;
    const db = adminDb();
    const { data } = await db.from("ambassador_attributions").select("ambassador_id, source, set_at").eq("student_id", e.studentId).maybeSingle();
    const at = data as { ambassador_id: string; source: "link" | "code"; set_at: string } | null;
    if (!at || at.ambassador_id === e.studentId) return;
    if (Date.now() - new Date(at.set_at).getTime() > ATTRIBUTION_DAYS * 86_400_000) return;
    const a = await ambassadorOf(at.ambassador_id);
    if (!a || !a.active) return;
    const pct = at.source === "link" ? a.link_pct : a.code_pct;
    const commission = Math.round((e.amount * pct) / 100);
    const { error } = await db.from("ambassador_referrals").insert({
      ambassador_id: a.user_id,
      student_id: e.studentId,
      payment_event_id: e.paymentEventId,
      source: at.source,
      amount: Math.round(e.amount),
      pct,
      commission,
      title: e.title.slice(0, 200),
    });
    if (error) return; // already credited
    const { data: st } = await db.from("users").select("full_name").eq("id", e.studentId).maybeSingle();
    const first = ((st as { full_name: string | null } | null)?.full_name ?? "").trim().split(/\s+/)[0] || "A student";
    await db.from("user_notifications").insert({
      user_id: a.user_id,
      kind: "ambassador_earned",
      title: `${first} subscribed with your ${at.source === "link" ? "link" : "code"}`,
      body: `+${dzd(commission)} (${pct}% of ${dzd(e.amount)})`,
      href: "/dashboard/ambassador",
      data: { payment_event_id: e.paymentEventId },
      dedupe_key: `amb:${e.paymentEventId}`,
    });
  } catch {
    /* a commission must never break a payment */
  }
}

export function newToken(): string {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(14));
  return Array.from(bytes, (b) => abc[b % abc.length]).join("");
}

export type AmbStats = { students: number; sales: number; earned: number; paid: number; owed: number };
export type RefRow = { id: string; student_id: string; source: "link" | "code"; amount: number; pct: number; commission: number; title: string | null; payout_id: string | null; created_at: string };
export type GrantRow = { id: string; token: string; duration: string; seats: number; used: number; active: boolean; expires_at: string | null; note: string | null; created_at: string };

export async function ambassadorDetails(userId: string): Promise<{ refs: RefRow[]; grants: GrantRow[]; payouts: { id: string; amount: number; note: string | null; created_at: string }[]; stats: AmbStats }> {
  const db = adminDb();
  const [{ data: r }, { data: g }, { data: p }] = await Promise.all([
    db.from("ambassador_referrals").select("id, student_id, source, amount, pct, commission, title, payout_id, created_at").eq("ambassador_id", userId).order("created_at", { ascending: false }).limit(1000),
    db.from("ambassador_grants").select("id, token, duration, seats, used, active, expires_at, note, created_at").eq("ambassador_id", userId).order("created_at", { ascending: false }),
    db.from("ambassador_payouts").select("id, amount, note, created_at").eq("ambassador_id", userId).order("created_at", { ascending: false }),
  ]);
  const refs = ((r ?? []) as RefRow[]).map((x) => ({ ...x, pct: Number(x.pct) }));
  const earned = refs.reduce((s, x) => s + x.commission, 0);
  const owed = refs.filter((x) => !x.payout_id).reduce((s, x) => s + x.commission, 0);
  return {
    refs,
    grants: (g ?? []) as GrantRow[],
    payouts: (p ?? []) as { id: string; amount: number; note: string | null; created_at: string }[],
    stats: { students: new Set(refs.map((x) => x.student_id)).size, sales: refs.length, earned, paid: earned - owed, owed },
  };
}

export async function siteBase(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const { headers } = await import("next/headers");
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  return `${host.startsWith("localhost") ? "http" : "https"}://${host}`;
}
