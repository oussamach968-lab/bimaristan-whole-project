import "server-only";

import { adminDb } from "@/lib/manual-payments";
import type { PromoDay } from "@/lib/b2b";

export const todayStr = () => new Date().toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

/** Days open for advertising from tomorrow (can't book today) for ~4 months, with taken ones marked. */
export async function promoCalendar(): Promise<PromoDay[]> {
  const from = addDays(todayStr(), 1);
  const to = addDays(todayStr(), 125);
  const db = adminDb();
  const [{ data: days }, { data: holds }] = await Promise.all([
    db.from("promo_days").select("day, is_exam").gte("day", from).lte("day", to).order("day", { ascending: true }),
    db.from("promo_day_holds").select("day").gte("day", from).lte("day", to),
  ]);
  const taken = new Set(((holds ?? []) as { day: string }[]).map((h) => String(h.day).slice(0, 10)));
  return ((days ?? []) as { day: string; is_exam: boolean }[]).map((d) => {
    const day = String(d.day).slice(0, 10);
    return { day, exam: !!d.is_exam, taken: taken.has(day) };
  });
}

/** How long each ad stays before the next one (seconds). */
export async function adRotateSeconds(): Promise<number> {
  try {
    const { data } = await adminDb().from("site_settings").select("value").eq("key", "ad_rotate_seconds").maybeSingle();
    const n = Number((data as { value: unknown } | null)?.value);
    return Number.isFinite(n) && n >= 3 && n <= 120 ? Math.round(n) : 6;
  } catch {
    return 6;
  }
}
