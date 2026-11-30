"use client";

import { useEffect, useRef } from "react";

import type { AdView } from "@/lib/ads";
import { T } from "@/components/i18n/lang-provider";
import { cn } from "@/lib/utils";

/** The banner: counts a view once it is on screen (once per visit), click goes through the counter. */
export function AdBanner({ ad, className }: { ad: AdView; className?: string }) {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const key = `bm_ad_seen_${ad.id}`;
    try {
      if (sessionStorage.getItem(key)) return;
    } catch {
      /* private mode: still count */
    }
    const io = new IntersectionObserver(
      (es) => {
        if (!es.some((e) => e.isIntersecting && e.intersectionRatio >= 0.5)) return;
        io.disconnect();
        try {
          sessionStorage.setItem(key, "1");
        } catch {
          /* ignore */
        }
        void fetch(`/api/ads/${ad.id}/view`, { method: "POST", keepalive: true }).catch(() => null);
      },
      { threshold: [0.5] }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ad.id]);

  const src = `/api/ads/${ad.id}/image?v=${encodeURIComponent(ad.v.slice(-24))}`;
  return (
    <div className={cn("relative", className)} data-testid="ad-slot">
      <a ref={ref} href={`/api/ads/${ad.id}/click`} target="_blank" rel="sponsored noopener" className="block overflow-hidden rounded-2xl border border-qcm-line bg-card shadow-sm dark:border-white/10" data-testid="ad-link">
        <picture>
          {ad.hasMobile && <source media="(max-width: 640px)" srcSet={`${src}&m=1`} />}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={ad.alt} loading="lazy" className="block h-auto w-full" />
        </picture>
      </a>
      <span className="pointer-events-none absolute right-2 top-2 rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
        <T>Ad</T>
      </span>
    </div>
  );
}
