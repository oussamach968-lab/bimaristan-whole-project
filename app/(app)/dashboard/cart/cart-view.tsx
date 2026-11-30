"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Trash2, Wallet, ShoppingCart } from "lucide-react";

import { removeFromCart, checkoutCartWithWallet, previewCartPromo } from "./actions";
import { PromoCodeField, type AppliedPromo } from "@/components/dashboard/promo/promo-code-field";
import type { CartItem } from "@/lib/cart-loader";

import { T, useT } from "@/components/i18n/lang-provider";
export function CartView({
  items,
  totalLabel,
  walletBalance,
}: {
  items: CartItem[];
  totalLabel: string;
  walletBalance: number;
}) {
  const tUi = useT();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [promo, setPromo] = useState<AppliedPromo | null>(null);

  function remove(courseId: string) {
    startTransition(async () => {
      await removeFromCart(courseId);
      router.refresh();
    });
  }
  function checkout() {
    setError(null);
    startTransition(async () => {
      const res = await checkoutCartWithWallet(promo?.code ?? null);
      if (!res.ok) setError(res.error);
      else router.push("/dashboard/courses");
    });
  }

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-qcm-line p-10 text-center dark:border-white/15">
        <ShoppingCart className="mx-auto size-10 text-qcm-muted dark:text-muted-foreground" />
        <p className="mt-3 text-sm text-qcm-muted dark:text-foreground/60"><T>Your cart is empty.</T></p>
        <Link href="/dashboard/explore" className="mt-4 inline-block rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white hover:bg-qcm-blue/90">
          <T>Browse courses</T>
        </Link>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      {/* Items */}
      <ul className="space-y-3">
        {items.map((item) => (
          <li key={item.courseId} className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-3 dark:border-white/10">
            <div className="aspect-video w-28 shrink-0 overflow-hidden rounded-lg bg-qcm-tintbg dark:bg-tint">
              {item.image && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={item.image} alt="" className="size-full object-cover" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <Link href={`/dashboard/courses/${item.slug}`} className="text-sm font-semibold text-foreground hover:text-qcm-blue">
                <T>{item.title}</T>
              </Link>
              <p className="mt-0.5 text-sm text-qcm-blue"><T>{item.priceLabel}</T></p>
            </div>
            <button onClick={() => remove(item.courseId)} disabled={pending} aria-label={tUi("Remove")} className="text-qcm-muted hover:text-destructive dark:text-muted-foreground">
              <Trash2 className="size-4" />
            </button>
          </li>
        ))}
      </ul>

      {/* Summary */}
      <aside className="h-fit rounded-xl border border-qcm-line bg-card p-6 dark:border-white/10 lg:sticky lg:top-6">
        <h2 className="text-lg font-semibold text-foreground"><T>Summary</T></h2>
        <div className="mt-4 flex justify-between text-sm">
          <span className="text-qcm-muted dark:text-foreground/60">{items.length} <T>course</T><T>{items.length === 1 ? "" : "s"}</T></span>
          <span className="font-semibold text-foreground"><T>{totalLabel}</T></span>
        </div>
        <div className="mt-2 flex justify-between border-t border-qcm-line pt-2 text-sm dark:border-white/10">
          <span className="text-qcm-muted dark:text-foreground/60"><T>Wallet balance</T></span>
          <span className="text-foreground"><T>{walletBalance.toLocaleString()}</T> <T>DZD</T></span>
        </div>

        <PromoCodeField
          watch={items.map((i) => i.courseId).join(",")}
          onChange={setPromo}
          check={async (c) => {
            const r = await previewCartPromo(c);
            return r.ok
              ? { ok: true as const, code: c.trim().toUpperCase(), original: r.total + r.discount, discount: r.discount, final: r.total, label: r.label }
              : r;
          }}
        />

        {error && <p className="mt-4 text-sm font-medium text-destructive"><T>{error}</T></p>}

        <button onClick={checkout} disabled={pending} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-qcm-blue py-3 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60">
          <Wallet className="size-4" /> {pending ? <T>{"Processing…"}</T> : <T>{"Pay with wallet"}</T>}
        </button>
        <p className="mt-2 text-center text-xs text-qcm-muted dark:text-muted-foreground">
          <T>Card payment (SATIM) coming soon. Wallet checkout works now.</T>
        </p>
      </aside>
    </div>
  );
}
