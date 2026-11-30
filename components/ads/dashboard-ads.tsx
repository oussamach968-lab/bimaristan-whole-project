import { liveAds } from "@/lib/ads";
import { adRotateSeconds } from "@/lib/b2b-db";
import { AdCarousel } from "@/components/ads/ad-carousel";

/** The dashboard ad banner: turns through every running ad. Nothing when there is none. */
export async function DashboardAds({ className }: { className?: string }) {
  const [ads, seconds] = await Promise.all([liveAds("dashboard"), adRotateSeconds()]);
  if (!ads.length) return null;
  return <AdCarousel ads={ads} seconds={seconds} className={className} />;
}
