import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireUser } from "@/lib/supabase/auth";
import { getCart } from "@/lib/cart-loader";
import { getWallet } from "@/lib/wallet";
import { CartView } from "./cart-view";

export const metadata: Metadata = { title: "Cart — Bimaristan" };

export default async function CartPage() {
  const user = await requireUser();
  const [cart, wallet] = await Promise.all([getCart(user.id), getWallet(user.id)]);

  return (
    <DashboardShell title="Cart" subtitle="Review & checkout">
      <CartView items={cart.items} totalLabel={cart.totalLabel} walletBalance={wallet.balance} />
    </DashboardShell>
  );
}
