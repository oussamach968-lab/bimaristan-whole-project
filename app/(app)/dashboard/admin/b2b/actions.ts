"use server";

import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/supabase/auth";
import { UUID_RE, adminDb } from "@/lib/manual-payments";

type Result = { ok: true } | { ok: false; error: string };
const STATUSES = ["pending", "accepted", "paid", "refused", "cancelled"] as const;

async function requireAdmin() {
  const me = await getAppUser();
  return me && ["admin", "super_admin"].includes(me.role) ? me : null;
}

export async function setB2BStatus(id: string, status: string, note: string | null): Promise<Result> {
  const me = await requireAdmin();
  if (!me) return { ok: false, error: "Only admins can do this." };
  if (!UUID_RE.test(id) || !STATUSES.includes(status as (typeof STATUSES)[number])) return { ok: false, error: "Something is wrong with this request." };
  const db = adminDb();
  const { data: row } = await db.from("b2b_requests").select("status, kind").eq("id", id).maybeSingle();
  const cur = row as { status: string; kind: string } | null;
  if (!cur) return { ok: false, error: "Request not found." };
  // refused / cancelled requests freed their days: they can't come back to life
  if (["refused", "cancelled"].includes(cur.status) && !["refused", "cancelled"].includes(status) && cur.kind === "promote") {
    return { ok: false, error: "This request's days were freed. Ask them to send a new request." };
  }
  const { error } = await db
    .from("b2b_requests")
    .update({ status, admin_note: note?.trim().slice(0, 2000) || null, handled_by: me.id, handled_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { ok: false, error: "Could not save." };
  revalidatePath("/dashboard/admin/b2b", "layout");
  revalidatePath("/business");
  return { ok: true };
}

/** Calendar: closed -> open -> exam day -> closed. Taken days can't change. */
export async function setPromoDay(day: string, state: "closed" | "open" | "exam"): Promise<Result> {
  const me = await requireAdmin();
  if (!me) return { ok: false, error: "Only admins can do this." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { ok: false, error: "Bad date." };
  const db = adminDb();
  const { data: hold } = await db.from("promo_day_holds").select("request_id").eq("day", day).maybeSingle();
  if (hold) return { ok: false, error: "This day is already taken by a request." };
  if (state === "closed") await db.from("promo_days").delete().eq("day", day);
  else await db.from("promo_days").upsert({ day, is_exam: state === "exam" }, { onConflict: "day" });
  revalidatePath("/dashboard/admin/b2b/days");
  revalidatePath("/business");
  return { ok: true };
}

/** Open (or close) many days at once: every day of a month, or weekdays only. */
export async function setPromoMonth(month: string, mode: "open_all" | "close_free"): Promise<Result> {
  const me = await requireAdmin();
  if (!me) return { ok: false, error: "Only admins can do this." };
  if (!/^\d{4}-\d{2}$/.test(month)) return { ok: false, error: "Bad month." };
  const [y, m] = month.split("-").map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const today = new Date().toISOString().slice(0, 10);
  const all = Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`).filter((d) => d > today);
  const db = adminDb();
  const { data: holds } = await db.from("promo_day_holds").select("day").in("day", all);
  const taken = new Set(((holds ?? []) as { day: string }[]).map((h) => String(h.day).slice(0, 10)));
  const free = all.filter((d) => !taken.has(d));
  if (mode === "open_all") {
    const { data: existing } = await db.from("promo_days").select("day").in("day", free);
    const have = new Set(((existing ?? []) as { day: string }[]).map((h) => String(h.day).slice(0, 10)));
    const add = free.filter((d) => !have.has(d)).map((day) => ({ day, is_exam: false }));
    if (add.length) await db.from("promo_days").insert(add);
  } else if (free.length) await db.from("promo_days").delete().in("day", free);
  revalidatePath("/dashboard/admin/b2b/days");
  revalidatePath("/business");
  return { ok: true };
}
