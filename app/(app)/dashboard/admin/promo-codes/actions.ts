"use server";

import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/supabase/auth";
import { UUID_RE, adminDb } from "@/lib/manual-payments";
import { normalizeCode } from "@/lib/promo-codes";

export type PromoAdminResult = { ok: true } | { ok: false; error: string };

async function superOnly() {
  const me = await getAppUser();
  if (!me || me.role !== "super_admin") return null;
  return me;
}

const uuidList = (raw: FormDataEntryValue[]): string[] | null => {
  const ids = raw.map(String).filter((x) => UUID_RE.test(x));
  return ids.length ? Array.from(new Set(ids)) : null;
};

/** Algeria time (UTC+1) date "2026-11-30" → that day at 23:59 in Algeria. */
function endOfDay(d: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  return new Date(`${d}T23:59:59+01:00`).toISOString();
}
function startOfDay(d: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  return new Date(`${d}T00:00:00+01:00`).toISOString();
}

export async function createPromoCode(formData: FormData): Promise<PromoAdminResult> {
  const me = await superOnly();
  if (!me) return { ok: false, error: "Only the super admin can create promo codes." };

  const code = normalizeCode(formData.get("code"));
  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) return { ok: false, error: "The code must be 3 to 30 letters or numbers (no spaces)." };
  const kind = formData.get("kind") === "fixed" ? "fixed" : "percent";
  const value = Math.round(Number(formData.get("value")));
  if (!(value > 0)) return { ok: false, error: "Give the discount (a number above 0)." };
  if (kind === "percent" && value > 100) return { ok: false, error: "A percentage can't be above 100." };
  const appliesTo = formData.getAll("applies_to").map(String).filter((x) => ["course", "pack", "subscription", "book"].includes(x));
  if (appliesTo.length === 0) return { ok: false, error: "Tick at least one: courses, packs, subscriptions or ebooks." };
  const startsAt = startOfDay(String(formData.get("starts_at") ?? ""));
  const expiresAt = endOfDay(String(formData.get("expires_at") ?? ""));
  if (startsAt && expiresAt && new Date(expiresAt) <= new Date(startsAt)) return { ok: false, error: "The end date must be after the start date." };
  const maxRaw = String(formData.get("max_uses") ?? "").trim();
  const maxUses = maxRaw ? Math.round(Number(maxRaw)) : null;
  if (maxRaw && !(maxUses && maxUses > 0)) return { ok: false, error: "Max uses must be a number above 0 (or empty for no limit)." };

  const { error } = await adminDb().from("promo_codes").insert({
    code,
    kind,
    value,
    applies_to: appliesTo,
    course_ids: appliesTo.includes("course") ? uuidList(formData.getAll("course_ids")) : null,
    pack_ids: appliesTo.includes("pack") ? uuidList(formData.getAll("pack_ids")) : null,
    plan_ids: appliesTo.includes("subscription") ? uuidList(formData.getAll("plan_ids")) : null,
    book_ids: appliesTo.includes("book") ? uuidList(formData.getAll("book_ids")) : null,
    starts_at: startsAt,
    expires_at: expiresAt,
    max_uses: maxUses,
    once_per_student: formData.get("once_per_student") === "on",
    note: String(formData.get("note") ?? "").trim().slice(0, 200) || null,
    created_by: me.id,
  });
  if (error) {
    if (/duplicate|unique/i.test(error.message)) return { ok: false, error: `The code ${code} already exists.` };
    return { ok: false, error: "Could not create the code. Try again." };
  }
  revalidatePath("/dashboard/admin/promo-codes");
  return { ok: true };
}

export async function setPromoActive(id: string, active: boolean): Promise<PromoAdminResult> {
  if (!(await superOnly())) return { ok: false, error: "Only the super admin can change promo codes." };
  if (!UUID_RE.test(id)) return { ok: false, error: "Code not found." };
  await adminDb().from("promo_codes").update({ active: !!active }).eq("id", id);
  revalidatePath("/dashboard/admin/promo-codes");
  return { ok: true };
}

/** Only a code that was never used can be deleted (otherwise switch it off). */
export async function deletePromoCode(id: string): Promise<PromoAdminResult> {
  if (!(await superOnly())) return { ok: false, error: "Only the super admin can delete promo codes." };
  if (!UUID_RE.test(id)) return { ok: false, error: "Code not found." };
  const db = adminDb();
  const { data } = await db.from("promo_redemptions").select("id").eq("promo_code_id", id).neq("status", "cancelled").limit(1);
  if (((data ?? []) as unknown[]).length) return { ok: false, error: "This code was already used. Switch it off instead, so its history stays." };
  await db.from("promo_codes").delete().eq("id", id);
  revalidatePath("/dashboard/admin/promo-codes");
  return { ok: true };
}
