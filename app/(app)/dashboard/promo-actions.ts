"use server";

import { getAppUser } from "@/lib/supabase/auth";
import { UUID_RE } from "@/lib/manual-payments";
import { bookPlanPrice } from "@/lib/books";
import { checkPromo, coursePlanPrice, packPrice, planPrice, type CoursePlanKey } from "@/lib/promo-codes";

export type PromoTarget =
  | { kind: "course"; refId: string; plan: CoursePlanKey }
  | { kind: "pack"; refId: string }
  | { kind: "subscription"; refId: string }
  | { kind: "book"; refId: string; plan: CoursePlanKey };

export type PromoPreview = { ok: true; code: string; original: number; discount: number; final: number; label: string } | { ok: false; error: string };

/** What a code changes on this item (the price is read on the server, never from the page). */
export async function previewPromo(code: string, target: PromoTarget): Promise<PromoPreview> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in." };
  if (!target || !UUID_RE.test(String(target.refId))) return { ok: false, error: "Something is wrong with this request." };
  let price: number | null = null;
  if (target.kind === "course") {
    if (!["exam", "yearly", "lifetime"].includes(target.plan)) return { ok: false, error: "Choose a plan first." };
    price = (await coursePlanPrice(target.refId, target.plan))?.price ?? null;
  } else if (target.kind === "pack") price = (await packPrice(target.refId))?.price ?? null;
  else if (target.kind === "subscription") price = (await planPrice(target.refId))?.price ?? null;
  else if (target.kind === "book") {
    if (!["exam", "yearly", "lifetime"].includes(target.plan)) return { ok: false, error: "Choose a plan first." };
    price = (await bookPlanPrice(target.refId, target.plan))?.price ?? null;
  }
  if (price === null) return { ok: false, error: "This item isn't available." };
  if (!(price > 0)) return { ok: false, error: "This is already free." };
  const c = await checkPromo({ code, studentId: me.id, kind: target.kind, refId: target.refId, amount: price });
  if (!c.ok) return c;
  return { ok: true, code: c.promo.code, original: c.original, discount: c.discount, final: c.final, label: c.label };
}
