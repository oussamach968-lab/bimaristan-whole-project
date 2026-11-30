/** Shared price/discount math so Explore, the course page and checkout agree. */

export type EffectivePrice = {
  finalDZD: number;
  originalDZD: number;
  discountActive: boolean;
  percent: number;
};

export function effectivePrice(
  price: number | string | null | undefined,
  discountPercent: number | null | undefined,
  discountUntil: string | null | undefined
): EffectivePrice {
  const original = Number(price ?? 0);
  const pct = Math.max(0, Math.min(100, Number(discountPercent ?? 0)));
  const active =
    pct > 0 && (!discountUntil || new Date(discountUntil).getTime() > Date.now());
  const final = active ? Math.round(original * (1 - pct / 100)) : original;
  return { finalDZD: final, originalDZD: original, discountActive: active, percent: active ? pct : 0 };
}

export function formatDZD(n: number): string {
  return n > 0 ? `${n.toLocaleString()} DZD` : "Free";
}
