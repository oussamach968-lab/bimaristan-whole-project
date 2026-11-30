import { adminDb } from "@/lib/manual-payments";
import { effectivePrice } from "@/lib/pricing";

/**
 * Promo codes (server side only).
 *
 * A code is checked again by the server at every payment, whatever the page showed.
 * Its use is written to promo_redemptions with the SAME key as the payment
 * ("enr:<id>", "sub:<id>", "pack:<invoice>", "mp:<id>", "wallet:<txn>"):
 *   pending  → the student is paying by card or BaridiMob/CCP
 *   used     → the payment is confirmed (wallet: straight away)
 *   cancelled→ the payment never happened
 */

export type PromoKind = "course" | "pack" | "subscription" | "book";

export type PromoRow = {
  id: string;
  code: string;
  kind: "percent" | "fixed";
  value: number | string;
  applies_to: string[];
  course_ids: string[] | null;
  pack_ids: string[] | null;
  plan_ids: string[] | null;
  book_ids: string[] | null;
  starts_at: string | null;
  expires_at: string | null;
  max_uses: number | null;
  once_per_student: boolean;
  active: boolean;
  note: string | null;
  created_at: string;
  owner_id?: string | null;
};

export const PROMO_COLS =
  "id, code, kind, value, applies_to, course_ids, pack_ids, plan_ids, book_ids, starts_at, expires_at, max_uses, once_per_student, active, note, created_at, owner_id";

/** Pending uses older than this no longer hold a place in the "max uses" count. */
const PENDING_HOLD_MS = 24 * 60 * 60 * 1000;

export function normalizeCode(raw: unknown): string {
  return String(raw ?? "").trim().toUpperCase().replace(/\s+/g, "");
}

export function discountOf(p: Pick<PromoRow, "kind" | "value">, amount: number): number {
  const v = Number(p.value);
  if (!(amount > 0)) return 0;
  const d = p.kind === "percent" ? Math.round((amount * Math.min(100, v)) / 100) : Math.round(v);
  return Math.max(0, Math.min(amount, d));
}

export function promoLabel(p: Pick<PromoRow, "kind" | "value">): string {
  return p.kind === "percent" ? `${Number(p.value)}% off` : `${Number(p.value).toLocaleString("en-US")} DZD off`;
}

export type PromoCheck =
  | { ok: true; promo: PromoRow; original: number; discount: number; final: number; label: string }
  | { ok: false; error: string };

/**
 * Can this student use this code on this item (refId = course / pack / plan id)?
 * For a cart, pass kind "course" and the list of course ids + their prices.
 */
export async function checkPromo(input: {
  code: string;
  studentId: string;
  kind: PromoKind;
  refId: string | null;
  amount: number;
  /** The payment key when this is a retry of the same payment (its own pending use doesn't count). */
  key?: string | null;
}): Promise<PromoCheck> {
  const code = normalizeCode(input.code);
  if (!code) return { ok: false, error: "Type a promo code." };
  const db = adminDb();
  const { data } = await db.from("promo_codes").select(PROMO_COLS).eq("code", code).maybeSingle();
  const p = data as PromoRow | null;
  if (!p || !p.active) return { ok: false, error: "This promo code doesn't exist or is no longer active." };
  if (p.owner_id && p.owner_id !== input.studentId) return { ok: false, error: "This code is personal: only its owner can use it." };
  const now = Date.now();
  if (p.starts_at && new Date(p.starts_at).getTime() > now) return { ok: false, error: "This promo code is not active yet." };
  if (p.expires_at && new Date(p.expires_at).getTime() <= now) return { ok: false, error: "This promo code has expired." };
  if (!p.applies_to.includes(input.kind)) {
    const what = input.kind === "subscription" ? "MCQ subscriptions" : input.kind === "pack" ? "packs" : input.kind === "book" ? "ebooks" : "courses";
    return { ok: false, error: `This promo code can't be used on ${what}.` };
  }
  const list = input.kind === "course" ? p.course_ids : input.kind === "pack" ? p.pack_ids : input.kind === "book" ? p.book_ids : p.plan_ids;
  if (list && list.length && (!input.refId || !list.includes(input.refId))) {
    return { ok: false, error: "This promo code can't be used on this item." };
  }

  // uses: confirmed ones + recent pending ones (other than this same payment)
  const { data: uses } = await db
    .from("promo_redemptions")
    .select("student_id, status, created_at, dedupe_key")
    .eq("promo_code_id", p.id)
    .neq("status", "cancelled");
  const live = ((uses ?? []) as { student_id: string; status: string; created_at: string; dedupe_key: string }[]).filter(
    (u) => u.dedupe_key !== input.key && (u.status === "used" || now - new Date(u.created_at).getTime() < PENDING_HOLD_MS)
  );
  if (p.max_uses && live.length >= p.max_uses) return { ok: false, error: "This promo code has been used the maximum number of times." };
  if (p.once_per_student && live.some((u) => u.student_id === input.studentId && u.status === "used")) {
    return { ok: false, error: "You have already used this promo code." };
  }

  const original = Math.max(0, Math.round(Number(input.amount) || 0));
  const discount = discountOf(p, original);
  if (discount <= 0) return { ok: false, error: "This promo code gives no discount on this price." };
  return { ok: true, promo: p, original, discount, final: original - discount, label: promoLabel(p) };
}

/** Write (or replace) the use of a code for this payment. code = null removes an old pending use. */
export async function holdPromo(
  key: string,
  check: Extract<PromoCheck, { ok: true }> | null,
  info: { studentId: string; kind: PromoKind; refId: string | null; title: string; method: string; used: boolean }
): Promise<void> {
  const db = adminDb();
  if (!check) {
    await db.from("promo_redemptions").delete().eq("dedupe_key", key).eq("status", "pending");
    return;
  }
  await db.from("promo_redemptions").upsert(
    {
      promo_code_id: check.promo.id,
      student_id: info.studentId,
      kind: info.kind,
      ref_id: info.refId,
      title: info.title,
      method: info.method,
      status: info.used ? "used" : "pending",
      original_amount: check.original,
      discount: check.discount,
      final_amount: check.final,
      dedupe_key: key,
      created_at: new Date().toISOString(),
      used_at: info.used ? new Date().toISOString() : null,
    },
    { onConflict: "dedupe_key" }
  );
}

/** The payment went through: the pending use becomes a real use. */
export async function confirmPromo(key: string): Promise<void> {
  try {
    await adminDb()
      .from("promo_redemptions")
      .update({ status: "used", used_at: new Date().toISOString() })
      .eq("dedupe_key", key)
      .eq("status", "pending");
  } catch {
    /* ignore */
  }
}

/** The payment will never happen (rejected, expired, cancelled). */
export async function cancelPromo(key: string): Promise<void> {
  try {
    await adminDb().from("promo_redemptions").update({ status: "cancelled" }).eq("dedupe_key", key).eq("status", "pending");
  } catch {
    /* ignore */
  }
}

/** The price paid recorded for this payment, when a code was used (null when none). */
export async function promoFinalFor(key: string): Promise<number | null> {
  const { data } = await adminDb().from("promo_redemptions").select("final_amount, status").eq("dedupe_key", key).maybeSingle();
  const r = data as { final_amount: number | string; status: string } | null;
  return r && r.status !== "cancelled" ? Number(r.final_amount) : null;
}

/* ------------------------------- prices (server) ------------------------------- */

export type CoursePlanKey = "exam" | "yearly" | "lifetime";

/** The same price the checkout uses for a course plan. */
export async function coursePlanPrice(courseId: string, plan: CoursePlanKey): Promise<{ price: number; title: string } | null> {
  const { data } = await adminDb()
    .from("courses")
    .select("title, price, price_exam, price_yearly, price_lifetime, discount_percent, discount_until, status")
    .eq("id", courseId)
    .maybeSingle();
  const c = data as {
    title: string; price: number | string | null; price_exam: number | null; price_yearly: number | null; price_lifetime: number | null;
    discount_percent: number | null; discount_until: string | null; status: string;
  } | null;
  if (!c || c.status !== "published") return null;
  const map: Record<CoursePlanKey, number | null> = { exam: c.price_exam, yearly: c.price_yearly, lifetime: c.price_lifetime };
  const raw = map[plan];
  const price = raw !== null && raw !== undefined ? Number(raw) : effectivePrice(c.price, c.discount_percent, c.discount_until).finalDZD;
  return { price, title: c.title };
}

export async function packPrice(packId: string): Promise<{ price: number; title: string } | null> {
  const { data } = await adminDb().from("course_packs").select("title, price, is_active").eq("id", packId).maybeSingle();
  const p = data as { title: string; price: number | string | null; is_active: boolean } | null;
  if (!p || !p.is_active) return null;
  return { price: Number(p.price ?? 0), title: p.title };
}

export async function planPrice(planId: string): Promise<{ price: number } | null> {
  const { data } = await adminDb().from("qcm_plans").select("price, is_active").eq("id", planId).maybeSingle();
  const p = data as { price: number | string; is_active: boolean } | null;
  if (!p || !p.is_active) return null;
  return { price: Number(p.price) };
}
