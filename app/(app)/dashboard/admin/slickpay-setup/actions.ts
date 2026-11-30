"use server";

import { getAppUser } from "@/lib/supabase/auth";
import { getAccounts, type SlickAccount } from "@/lib/slickpay";

export type SetupResult = { ok: true; accounts: SlickAccount[] } | { ok: false; error: string };

/** Fetch the merchant's SlickPay bank accounts so the admin can copy the UUID
 *  into SLICKPAY_ACCOUNT_UUID. */
export async function listAccounts(): Promise<SetupResult> {
  const me = await getAppUser();
  if (!me || !(me.role === "super_admin" || me.role === "admin")) {
    return { ok: false, error: "Not authorized." };
  }
  const res = await getAccounts();
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, accounts: res.accounts };
}
