import { createAdminClient } from "@/lib/supabase/server";

export type AdminCard = {
  id: string;
  last4: string;
  faceValue: number;
  status: string;
  createdAt: string;
  redeemedAt: string | null;
};

/** Recent top-up cards for super-admin overview (raw codes are never stored). */
export async function getRecentCards(limit = 50): Promise<AdminCard[]> {
  const admin = createAdminClient();
  const { data } = await (admin as unknown as {
    from: (t: string) => {
      select: (c: string) => { order: (c: string, o: { ascending: boolean }) => { limit: (n: number) => Promise<{ data: unknown }> } };
    };
  })
    .from("mecary_cards")
    .select("id, code_last4, face_value, status, created_at, redeemed_at")
    .order("created_at", { ascending: false })
    .limit(limit);

  return ((data ?? []) as {
    id: string; code_last4: string; face_value: number | string;
    status: string; created_at: string; redeemed_at: string | null;
  }[]).map((c) => ({
    id: c.id,
    last4: (c.code_last4 ?? "").trim(),
    faceValue: Number(c.face_value),
    status: c.status,
    createdAt: c.created_at,
    redeemedAt: c.redeemed_at,
  }));
}
