import { createAdminClient } from "@/lib/supabase/server";
import type { LooseDb } from "@/lib/loose-db";

/**
 * BaridiMob / CCP payments: shared rules and loaders (server side only).
 * Everything here talks to the database with the service role, after the
 * calling action / page has checked who the person is.
 */

export type ManualMethod = "baridimob" | "ccp";
export type ManualStatus = "awaiting_proof" | "submitted" | "approved" | "rejected" | "expired" | "cancelled";
export type CoursePlan = "exam" | "yearly" | "lifetime";

/** How long a student has to send the proof after starting the payment. */
export const WINDOW_MINUTES: Record<ManualMethod, number> = { baridimob: 20, ccp: 24 * 60 };
export const METHOD_LABEL: Record<ManualMethod, string> = { baridimob: "BaridiMob", ccp: "CCP" };
export const COURSE_PLAN_LABEL: Record<CoursePlan, string> = { exam: "Exam Access", yearly: "Yearly", lifetime: "Lifetime" };
export const PAYMENT_WAYS = ["slickpay", "manual", "wallet"] as const;
export type PaymentWay = (typeof PAYMENT_WAYS)[number];

export function adminDb(): LooseDb {
  return createAdminClient() as unknown as LooseDb;
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* ------------------------------ staff accounts ------------------------------ */

export type StaffAccount = {
  userId: string;
  holderName: string;
  baridimobRip: string | null;
  ccpNumber: string | null;
  ccpKey: string | null;
};

type AccountRow = {
  user_id: string;
  holder_name: string;
  baridimob_rip: string | null;
  ccp_number: string | null;
  ccp_key: string | null;
};

const toAccount = (r: AccountRow): StaffAccount => ({
  userId: r.user_id,
  holderName: r.holder_name,
  baridimobRip: r.baridimob_rip,
  ccpNumber: r.ccp_number,
  ccpKey: r.ccp_key,
});

export async function getAccount(userId: string): Promise<StaffAccount | null> {
  const { data } = await adminDb()
    .from("staff_payment_accounts")
    .select("user_id, holder_name, baridimob_rip, ccp_number, ccp_key")
    .eq("user_id", userId)
    .maybeSingle();
  return data ? toAccount(data as AccountRow) : null;
}

export async function getAccounts(userIds: string[]): Promise<Map<string, StaffAccount>> {
  const out = new Map<string, StaffAccount>();
  if (userIds.length === 0) return out;
  const { data } = await adminDb()
    .from("staff_payment_accounts")
    .select("user_id, holder_name, baridimob_rip, ccp_number, ccp_key")
    .in("user_id", userIds);
  for (const r of (data ?? []) as AccountRow[]) out.set(r.user_id, toAccount(r));
  return out;
}

/** The ways a student can pay this person by hand. */
export function methodsOf(acc: StaffAccount | null): ManualMethod[] {
  if (!acc) return [];
  const m: ManualMethod[] = [];
  if (acc.baridimobRip) m.push("baridimob");
  if (acc.ccpNumber && acc.ccpKey) m.push("ccp");
  return m;
}

/** The number the student must send to, written the way it is shown on screen. */
export function accountNumber(acc: StaffAccount, method: ManualMethod): string {
  if (method === "baridimob") return acc.baridimobRip ?? "";
  return `${acc.ccpNumber ?? ""} (key ${acc.ccpKey ?? ""})`;
}

export type AccountInput = { holderName: string; baridimobRip: string; ccpNumber: string; ccpKey: string };

/** Checks what a staff member typed. Returns clean values or a message. */
export function cleanAccount(input: AccountInput): { ok: true; value: { holder_name: string; baridimob_rip: string | null; ccp_number: string | null; ccp_key: string | null } } | { ok: false; error: string } {
  const holder = String(input.holderName ?? "").replace(/\s+/g, " ").trim();
  const rip = String(input.baridimobRip ?? "").replace(/[\s.-]/g, "");
  const ccp = String(input.ccpNumber ?? "").replace(/[\s.-]/g, "");
  const key = String(input.ccpKey ?? "").replace(/[\s.-]/g, "");
  if (holder.length < 2 || holder.length > 80) return { ok: false, error: "Enter the account holder's name exactly as it appears on the account." };
  if (rip && !/^\d{20}$/.test(rip)) return { ok: false, error: "The BaridiMob RIP must be exactly 20 digits." };
  if (ccp && !/^\d{4,10}$/.test(ccp)) return { ok: false, error: "The CCP number must be 4 to 10 digits." };
  if (key && !/^\d{2}$/.test(key)) return { ok: false, error: "The CCP key must be 2 digits." };
  if ((ccp && !key) || (!ccp && key)) return { ok: false, error: "Enter both the CCP number and its 2-digit key." };
  if (!rip && !ccp) return { ok: false, error: "Add a BaridiMob RIP, a CCP number with its key, or both." };
  return { ok: true, value: { holder_name: holder, baridimob_rip: rip || null, ccp_number: ccp || null, ccp_key: key || null } };
}

/** Space the 20-digit RIP in groups so it is easy to read and copy. */
export function prettyRip(rip: string): string {
  return rip.replace(/\D/g, "").replace(/^(\d{3})(\d{5})(\d{10})(\d{2})$/, "$1 $2 $3 $4");
}

/* --------------------------------- payees ----------------------------------- */

export type Payee = { userId: string; account: StaffAccount };

/** A course is paid to its instructor. */
export async function resolveCoursePayee(instructorId: string | null): Promise<Payee | null> {
  if (!instructorId) return null;
  const account = await getAccount(instructorId);
  return account && methodsOf(account).length > 0 ? { userId: instructorId, account } : null;
}

/** A subscription is paid to the faculty's responsible admin; the super admin when there is none. */
export async function resolveSubscriptionPayee(facultyId: string): Promise<Payee | null> {
  const db = adminDb();
  const { data: fa } = await db
    .from("faculty_admins")
    .select("user_id, created_at")
    .eq("faculty_id", facultyId)
    .order("created_at", { ascending: true });
  const ids = ((fa ?? []) as { user_id: string }[]).map((r) => r.user_id);
  if (ids.length > 0) {
    const accounts = await getAccounts(ids);
    for (const id of ids) {
      const a = accounts.get(id);
      if (a && methodsOf(a).length > 0) return { userId: id, account: a };
    }
  }
  const { data: sa } = await db.from("users").select("id, created_at").eq("role", "super_admin").order("created_at", { ascending: true });
  const sids = ((sa ?? []) as { id: string }[]).map((r) => r.id);
  const accounts = await getAccounts(sids);
  for (const id of sids) {
    const a = accounts.get(id);
    if (a && methodsOf(a).length > 0) return { userId: id, account: a };
  }
  return null;
}

/* ------------------------------ who can review ------------------------------ */

export type Reviewer = { id: string; role: string };

export async function myFacultyIds(userId: string): Promise<string[]> {
  const { data } = await adminDb().from("faculty_admins").select("faculty_id").eq("user_id", userId);
  return ((data ?? []) as { faculty_id: string }[]).map((r) => r.faculty_id);
}

export type PaymentRow = {
  id: string;
  kind: "course" | "subscription" | "book";
  method: ManualMethod;
  status: ManualStatus;
  student_id: string;
  amount: number | string;
  title: string;
  course_id: string | null;
  book_id: string | null;
  book_pack_id?: string | null;
  course_plan: CoursePlan | null;
  qcm_plan_id: string | null;
  faculty_id: string | null;
  year_id: string | null;
  payee_id: string | null;
  payee_holder: string;
  payee_account: string;
  expires_at: string;
  proof_path: string | null;
  proof_submitted_at: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  reject_reason: string | null;
  enrollment_id: string | null;
  subscription_id: string | null;
  created_at: string;
};

export const PAYMENT_COLUMNS =
  "id, kind, method, status, student_id, amount, title, course_id, book_id, book_pack_id, course_plan, qcm_plan_id, faculty_id, year_id, payee_id, payee_holder, payee_account, expires_at, proof_path, proof_submitted_at, reviewed_by, reviewed_at, reject_reason, enrollment_id, subscription_id, created_at";

/**
 * May this person review (approve / reject) this payment?
 *  - super admin: everything
 *  - the person the money was paid to (the course's instructor, or the faculty responsible / super admin for a subscription)
 *  - an admin who is responsible for the subscription's faculty
 */
export function canReviewPayment(me: Reviewer, p: Pick<PaymentRow, "kind" | "payee_id" | "faculty_id">, myFaculties: string[]): boolean {
  if (me.role === "super_admin") return true;
  if (p.payee_id && p.payee_id === me.id && (me.role === "instructor" || me.role === "admin")) return true;
  if (me.role === "admin" && p.kind === "subscription" && p.faculty_id && myFaculties.includes(p.faculty_id)) return true;
  return false;
}

/** Marks requests whose time to send the proof ran out. Cheap and safe to repeat. */
export async function expireOverdue(studentId?: string): Promise<void> {
  let q = adminDb()
    .from("manual_payments")
    .update({ status: "expired" })
    .eq("status", "awaiting_proof")
    .lt("expires_at", new Date().toISOString());
  if (studentId) q = q.eq("student_id", studentId);
  const { data } = await q.select("id");
  // a promo code held by a payment that ran out is free again
  const ids = ((data ?? []) as { id: string }[]).map((r) => `mp:${r.id}`);
  if (ids.length) {
    await adminDb().from("promo_redemptions").update({ status: "cancelled" }).in("dedupe_key", ids).eq("status", "pending");
  }
}

/** Short message for a reviewer or student bell. Failures are ignored on purpose. */
export async function notify(
  userIds: string[],
  n: { kind: string; title: string; body: string; href: string; key: string }
): Promise<void> {
  const db = adminDb();
  for (const uid of Array.from(new Set(userIds.filter(Boolean)))) {
    await db.from("user_notifications").insert({
      user_id: uid,
      kind: n.kind,
      title: n.title,
      body: n.body,
      href: n.href,
      data: {},
      dedupe_key: n.key,
    });
  }
}

export function formatDZ(n: number | string): string {
  return `${Number(n).toLocaleString("en-US")} DZD`;
}

/**
 * Instructors choose how each of their courses may be paid. Returns a message
 * when one of these courses does NOT allow the given way (so the purchase must stop).
 */
export async function courseWaysError(courseIds: string[], way: PaymentWay): Promise<string | null> {
  if (courseIds.length === 0) return null;
  const { data } = await adminDb().from("courses").select("id, title, payment_methods").in("id", courseIds);
  const blocked = ((data ?? []) as { id: string; title: string; payment_methods: string[] | null }[]).filter(
    (c) => !(c.payment_methods ?? [...PAYMENT_WAYS]).includes(way)
  );
  if (blocked.length === 0) return null;
  const names = blocked.map((c) => `"${c.title}"`).join(", ");
  const label = way === "wallet" ? "the wallet" : way === "slickpay" ? "card payment (SlickPay)" : "BaridiMob / CCP";
  return `${names} can't be paid with ${label}. Choose another way to pay.`;
}
