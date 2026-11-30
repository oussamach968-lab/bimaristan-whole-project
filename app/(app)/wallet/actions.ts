"use server";

import { revalidatePath } from "next/cache";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";
import { hashCode } from "@/lib/wallet";

export type RedeemResult =
  | { ok: true; amount: number; balance: number }
  | { ok: false; error: string };

/** Redeem a top-up card code into the caller's wallet (atomic RPC). */
export async function redeemCard(rawCode: string): Promise<RedeemResult> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in." };

  const code = rawCode.trim();
  if (code.length < 6) return { ok: false, error: "Enter the full card code." };

  const supabase = await createClient();
  const { data, error } = await (supabase as unknown as {
    rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
  }).rpc("redeem_card", { p_code_hash: hashCode(code) });

  if (error) return { ok: false, error: error.message };
  const res = data as { ok: boolean; error?: string; amount?: number; balance?: number };
  if (!res?.ok) return { ok: false, error: res?.error ?? "Could not redeem this card." };

  revalidatePath("/wallet");
  return { ok: true, amount: Number(res.amount), balance: Number(res.balance) };
}

export type CreateCardResult = { ok: true } | { ok: false; error: string };

/** Super admin: create a top-up card with a chosen code + amount. */
export async function createCard(rawCode: string, amount: number): Promise<CreateCardResult> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Not signed in." };
  if (me.role !== "super_admin")
    return { ok: false, error: "Only a super admin can create cards." };

  const code = rawCode.trim().toUpperCase();
  if (code.length < 6) return { ok: false, error: "Code must be at least 6 characters." };
  const value = Math.round(Number(amount) || 0);
  if (value <= 0) return { ok: false, error: "Amount must be greater than 0." };

  const admin = createAdminClient();

  // 1. Create the parent batch (batch_id is a FK → card_batches.id).
  const { data: batch, error: batchErr } = await (admin as unknown as {
    from: (t: string) => {
      insert: (v: unknown) => {
        select: (c: string) => { single: <T>() => Promise<{ data: T | null; error: { message: string } | null }> };
      };
    };
  })
    .from("card_batches")
    .insert({
      name: `Card ${code.slice(-4)} · ${new Date().toISOString().slice(0, 10)}`,
      face_value: value,
      quantity: 1,
      created_by: me.id,
    })
    .select("id")
    .single<{ id: string }>();

  if (batchErr || !batch) {
    return { ok: false, error: batchErr?.message ?? "Could not create card batch." };
  }

  // 2. Create the card under that batch.
  const { error } = await (admin as unknown as {
    from: (t: string) => { insert: (v: unknown) => Promise<{ error: { message: string } | null }> };
  })
    .from("mecary_cards")
    .insert({
      batch_id: batch.id,
      code_hash: hashCode(code),
      code_last4: code.slice(-4),
      face_value: value,
      status: "active",
    });

  if (error) {
    // Unique violation on code_hash → duplicate code.
    if (/duplicate|unique/i.test(error.message))
      return { ok: false, error: "That code already exists. Use a different one." };
    return { ok: false, error: error.message };
  }
  revalidatePath("/dashboard/admin/cards");
  return { ok: true };
}
