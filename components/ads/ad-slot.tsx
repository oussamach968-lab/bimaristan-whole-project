import { pickAd, type AdPlacement } from "@/lib/ads";
import { AdBanner } from "@/components/ads/ad-banner";

/** An ad space: shows one running ad for this place, or nothing when there is none. */
export async function AdSlot({ placement, className }: { placement: AdPlacement; className?: string }) {
  const ad = await pickAd(placement);
  if (!ad) return null;
  return <AdBanner ad={ad} className={className} />;
}
