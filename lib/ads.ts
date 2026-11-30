import "server-only";

import { adminDb } from "@/lib/manual-payments";
import { getAppUser } from "@/lib/supabase/auth";

export type AdPlacement = "dashboard" | "exam_calculator";
export const AD_PLACEMENTS: { id: AdPlacement; label: string }[] = [
  { id: "dashboard", label: "Dashboard banner" },
  { id: "exam_calculator", label: "Exam calculator strip" },
];

export type AdRow = {
  id: string;
  advertiser: string;
  title: string | null;
  link_url: string;
  placements: AdPlacement[];
  image_path: string | null;
  image_mobile_path: string | null;
  starts_at: string | null;
  ends_at: string | null;
  active: boolean;
  views: number;
  clicks: number;
  created_at: string;
};
export const AD_COLS = "id, advertiser, title, link_url, placements, image_path, image_mobile_path, starts_at, ends_at, active, views, clicks, created_at";

/** What a page needs to show an ad (no counts, no advertiser details beyond the alt text). */
export type AdView = { id: string; alt: string; hasMobile: boolean; v: string };

const today = () => new Date().toISOString().slice(0, 10);

/** Is it running today? (active, picture uploaded, inside its dates) */
export function isLive(a: Pick<AdRow, "active" | "image_path" | "starts_at" | "ends_at">, day = today()): boolean {
  if (!a.active || !a.image_path) return false;
  if (a.starts_at && a.starts_at > day) return false;
  if (a.ends_at && a.ends_at < day) return false;
  return true;
}

const toView = (a: AdRow): AdView => ({ id: a.id, alt: a.title || a.advertiser, hasMobile: !!a.image_mobile_path, v: (a.image_mobile_path ?? "") + (a.image_path ?? "") });

/** Every running ad for this place, in a random order (the dashboard banner turns through them). */
export async function liveAds(placement: AdPlacement, max = 10): Promise<AdView[]> {
  try {
    const { data } = await adminDb().from("ads").select(AD_COLS).eq("active", true);
    const live = ((data ?? []) as AdRow[]).filter((a) => (a.placements ?? []).includes(placement) && isLive(a));
    for (let i = live.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [live[i], live[j]] = [live[j], live[i]];
    }
    return live.slice(0, max).map(toView);
  } catch {
    return [];
  }
}

/** One running ad for this place, picked at random so every advertiser gets shown. */
export async function pickAd(placement: AdPlacement): Promise<AdView | null> {
  try {
    const { data } = await adminDb().from("ads").select(AD_COLS).eq("active", true);
    const live = ((data ?? []) as AdRow[]).filter((a) => (a.placements ?? []).includes(placement) && isLive(a));
    if (!live.length) return null;
    return toView(live[Math.floor(Math.random() * live.length)]);
  } catch {
    return null;
  }
}

/** Count a view or click. Your own (admin) visits are not counted, so advertisers get real numbers. */
export async function countAd(id: string, kind: "view" | "click"): Promise<void> {
  const me = await getAppUser().catch(() => null);
  if (me && ["admin", "super_admin"].includes(me.role)) return;
  await adminDb().rpc("ad_count", { p_id: id, p_kind: kind });
}
