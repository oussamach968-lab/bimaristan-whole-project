import "server-only";

import { adminDb } from "@/lib/manual-payments";

export type BuyerKind = "course" | "book" | "qcm";

/** How many students already bought it (0 when it can't be counted — the page still works). */
export async function buyerCount(kind: BuyerKind, id?: string | null): Promise<number> {
  try {
    const { data, error } = await adminDb().rpc("buyer_count", { p_kind: kind, p_id: id ?? null });
    if (error) return 0;
    const n = Number(data);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}
