import { adminDb, getAccount, prettyRip } from "@/lib/manual-payments";

/**
 * Instructor payouts (server side only).
 *   BaridiMob / CCP sale  → the instructor holds the money → he owes the commission.
 *   Wallet / SlickPay sale → Bimaristan holds the money → it owes the instructor his share.
 * Each confirmed payment keeps the commission % in force at that moment.
 */

export const DEFAULT_PLATFORM_PERCENT = 30;

export async function platformPercent(instructorId: string): Promise<number> {
  const { data } = await adminDb().from("instructor_terms").select("platform_percent").eq("user_id", instructorId).maybeSingle();
  const r = data as { platform_percent: number | string } | null;
  return r ? Number(r.platform_percent) : DEFAULT_PLATFORM_PERCENT;
}

export async function platformPercents(ids: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (ids.length === 0) return out;
  const { data } = await adminDb().from("instructor_terms").select("user_id, platform_percent").in("user_id", ids);
  for (const r of (data ?? []) as { user_id: string; platform_percent: number | string }[]) out.set(r.user_id, Number(r.platform_percent));
  for (const id of ids) if (!out.has(id)) out.set(id, DEFAULT_PLATFORM_PERCENT);
  return out;
}

export type Settlement = {
  id: string;
  direction: "to_platform" | "to_instructor";
  amount: number;
  status: "requested" | "sent" | "confirmed" | "cancelled";
  note: string | null;
  requestedAt: string;
  payToHolder: string | null;
  payToAccount: string | null;
  sentReference: string | null;
  proofPath: string | null;
  sentAt: string | null;
  confirmedAt: string | null;
};

export type PayoutSummary = {
  percent: number;
  /** Sales the instructor collected himself (BaridiMob / CCP). */
  collectedByInstructor: number;
  /** Sales Bimaristan collected (wallet / SlickPay). */
  collectedByPlatform: number;
  /** Bimaristan's commission on the instructor's own collections. */
  instructorOwes: number;
  /** The instructor's share of what Bimaristan collected. */
  platformOwes: number;
  paidToPlatform: number;
  paidToInstructor: number;
  /** > 0: the instructor owes Bimaristan this much. < 0: Bimaristan owes the instructor. */
  net: number;
  settlements: Settlement[];
  open: Settlement | null;
};

const r2 = (n: number) => Math.round(n);

export async function payoutSummary(instructorId: string): Promise<PayoutSummary> {
  const db = adminDb();
  const percent = await platformPercent(instructorId);
  const [{ data: ev }, { data: st }] = await Promise.all([
    db.from("payment_events").select("method, amount, platform_percent, kind").eq("payee_id", instructorId),
    db
      .from("instructor_settlements")
      .select("id, direction, amount, status, note, requested_at, pay_to_holder, pay_to_account, sent_reference, proof_path, sent_at, confirmed_at")
      .eq("instructor_id", instructorId)
      .order("requested_at", { ascending: false }),
  ]);
  let collectedByInstructor = 0;
  let collectedByPlatform = 0;
  let instructorOwes = 0;
  let platformOwes = 0;
  for (const e of (ev ?? []) as { method: string; amount: number | string; platform_percent: number | string | null; kind: string }[]) {
    if (e.kind === "subscription") continue;
    const amount = Number(e.amount);
    const p = e.platform_percent === null || e.platform_percent === undefined ? percent : Number(e.platform_percent);
    if (e.method === "baridimob" || e.method === "ccp") {
      collectedByInstructor += amount;
      instructorOwes += (amount * p) / 100;
    } else {
      collectedByPlatform += amount;
      platformOwes += (amount * (100 - p)) / 100;
    }
  }
  const settlements: Settlement[] = ((st ?? []) as {
    id: string; direction: "to_platform" | "to_instructor"; amount: number | string; status: Settlement["status"]; note: string | null;
    requested_at: string; pay_to_holder: string | null; pay_to_account: string | null; sent_reference: string | null; proof_path: string | null;
    sent_at: string | null; confirmed_at: string | null;
  }[]).map((s) => ({
    id: s.id,
    direction: s.direction,
    amount: Number(s.amount),
    status: s.status,
    note: s.note,
    requestedAt: s.requested_at,
    payToHolder: s.pay_to_holder,
    payToAccount: s.pay_to_account,
    sentReference: s.sent_reference,
    proofPath: s.proof_path,
    sentAt: s.sent_at,
    confirmedAt: s.confirmed_at,
  }));
  const paidToPlatform = settlements.filter((s) => s.direction === "to_platform" && s.status === "confirmed").reduce((a, s) => a + s.amount, 0);
  const paidToInstructor = settlements.filter((s) => s.direction === "to_instructor" && s.status === "confirmed").reduce((a, s) => a + s.amount, 0);
  const net = r2(instructorOwes - paidToPlatform - (platformOwes - paidToInstructor));
  return {
    percent,
    collectedByInstructor: r2(collectedByInstructor),
    collectedByPlatform: r2(collectedByPlatform),
    instructorOwes: r2(instructorOwes),
    platformOwes: r2(platformOwes),
    paidToPlatform: r2(paidToPlatform),
    paidToInstructor: r2(paidToInstructor),
    net,
    settlements,
    open: settlements.find((s) => s.direction === "to_platform" && (s.status === "requested" || s.status === "sent")) ?? null,
  };
}

/** Where instructors send Bimaristan's share: the super admin's BaridiMob / CCP account. */
export async function platformAccount(superAdminId: string): Promise<{ holder: string; text: string } | null> {
  const acc = await getAccount(superAdminId);
  if (!acc) return null;
  const parts: string[] = [];
  if (acc.baridimobRip) parts.push(`BaridiMob RIP ${prettyRip(acc.baridimobRip)}`);
  if (acc.ccpNumber && acc.ccpKey) parts.push(`CCP ${acc.ccpNumber} key ${acc.ccpKey}`);
  if (parts.length === 0) return null;
  return { holder: acc.holderName, text: parts.join(" · ") };
}
