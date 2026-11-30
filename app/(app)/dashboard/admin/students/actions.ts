"use server";

import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export type AdminResult = { ok: true; message?: string } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

type Rpc = (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

/** Calls one admin SQL function. The database re-checks the caller's role, so this is only a first gate. */
async function call(fn: string, args: Record<string, unknown>, userId: string): Promise<AdminResult> {
  const me = await getAppUser();
  if (!me || (me.role !== "admin" && me.role !== "super_admin")) return { ok: false, error: "Not authorized." };

  const supabase = await createClient();
  const { data, error } = await (supabase as unknown as { rpc: Rpc }).rpc(fn, args);
  if (error) {
    return { ok: false, error: error.message.includes("not_authorized") ? "Not authorized." : "Something went wrong. Please try again." };
  }
  const res = data as { ok?: boolean; error?: string } | null;
  if (!res?.ok) return { ok: false, error: res?.error ?? "Something went wrong." };

  revalidatePath(`/dashboard/admin/students/${userId}`);
  revalidatePath("/dashboard/admin/revenue");
  return { ok: true };
}

const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

/** "2026-12-31" -> end of that day (UTC). */
function endOfDay(day: string): string | null {
  if (!DAY.test(day) || Number.isNaN(Date.parse(day))) return null;
  return `${day}T23:59:59Z`;
}

export async function adjustWallet(fd: FormData): Promise<AdminResult> {
  const userId = text(fd, "user_id");
  const kind = text(fd, "kind");
  const amount = Number(text(fd, "amount"));
  if (!UUID.test(userId)) return { ok: false, error: "Student not found." };
  if (kind !== "credit" && kind !== "debit") return { ok: false, error: "Choose credit or debit." };
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: "Enter an amount above 0." };
  return call("admin_wallet_adjust", { p_user: userId, p_kind: kind, p_amount: amount, p_reason: text(fd, "reason") }, userId);
}

export async function refundSubscription(fd: FormData): Promise<AdminResult> {
  const userId = text(fd, "user_id");
  const subId = text(fd, "sub_id");
  const amount = Number(text(fd, "amount"));
  if (!UUID.test(userId) || !UUID.test(subId)) return { ok: false, error: "Subscription not found." };
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: "Enter a refund amount above 0." };
  return call(
    "admin_refund_subscription",
    { p_sub: subId, p_amount: amount, p_cancel: fd.get("cancel") === "on", p_reason: text(fd, "reason") },
    userId
  );
}

export async function updateSubscription(fd: FormData): Promise<AdminResult> {
  const userId = text(fd, "user_id");
  const subId = text(fd, "sub_id");
  if (!UUID.test(userId) || !UUID.test(subId)) return { ok: false, error: "Subscription not found." };

  const statusRaw = text(fd, "status");
  const status = ["active", "canceled", "expired"].includes(statusRaw) ? statusRaw : null;
  const dayRaw = text(fd, "expires_day");
  const expires = dayRaw ? endOfDay(dayRaw) : null;
  if (dayRaw && !expires) return { ok: false, error: "Pick a valid end date." };
  const planRaw = text(fd, "plan_id");
  if (planRaw && !UUID.test(planRaw)) return { ok: false, error: "Pick a valid plan." };

  return call(
    "admin_update_subscription",
    { p_sub: subId, p_status: status, p_expires_at: expires, p_plan_id: planRaw || null, p_reason: text(fd, "reason") },
    userId
  );
}

export async function grantSubscription(fd: FormData): Promise<AdminResult> {
  const userId = text(fd, "user_id");
  const planId = text(fd, "plan_id");
  if (!UUID.test(userId)) return { ok: false, error: "Student not found." };
  if (!UUID.test(planId)) return { ok: false, error: "Pick a plan." };
  const dayRaw = text(fd, "expires_day");
  const expires = dayRaw ? endOfDay(dayRaw) : null;
  if (dayRaw && !expires) return { ok: false, error: "Pick a valid end date." };
  return call("admin_grant_subscription", { p_user: userId, p_plan: planId, p_expires_at: expires, p_reason: text(fd, "reason") }, userId);
}
