import { createHash } from "crypto";

import { createClient } from "@/lib/supabase/server";

/** Hash a raw card code the same way on create and redeem (sha256 hex). */
export function hashCode(raw: string): string {
  return createHash("sha256").update(raw.trim().toUpperCase()).digest("hex");
}

export type WalletInfo = { balance: number; currency: string; status: string };

/** The caller's wallet balance (0 if none yet). */
export async function getWallet(userId: string): Promise<WalletInfo> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("wallets")
    .select("balance, currency, status")
    .eq("user_id", userId)
    .maybeSingle<{ balance: number | string; currency: string; status: string }>();
  return {
    balance: data ? Number(data.balance) : 0,
    currency: data?.currency?.trim() || "DZD",
    status: data?.status ?? "active",
  };
}

export type WalletTxn = {
  id: string;
  type: string;
  amount: number;
  balanceAfter: number;
  description: string | null;
  createdAt: string;
};

/** The caller's recent transactions (newest first). */
export async function getTransactions(userId: string, limit = 50): Promise<WalletTxn[]> {
  const supabase = await createClient();
  const { data: wallet } = await supabase
    .from("wallets").select("id").eq("user_id", userId).maybeSingle<{ id: string }>();
  if (!wallet) return [];

  const { data } = await supabase
    .from("transactions")
    .select("id, type, amount, balance_after, description, created_at")
    .eq("wallet_id", wallet.id)
    .order("created_at", { ascending: false })
    .limit(limit);

  return ((data ?? []) as unknown as {
    id: string; type: string; amount: number | string;
    balance_after: number | string; description: string | null; created_at: string;
  }[]).map((t) => ({
    id: t.id,
    type: t.type,
    amount: Number(t.amount),
    balanceAfter: Number(t.balance_after),
    description: t.description,
    createdAt: t.created_at,
  }));
}
