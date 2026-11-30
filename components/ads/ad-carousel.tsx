"use client";

import { useEffect, useRef, useState } from "react";

import type { AdView } from "@/lib/ads";
import { T, useT } from "@/components/i18n/lang-provider";
import { cn } from "@/lib/utils";


function countView(id: string) {
  const key = `bm_ad_seen_${id}`;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch {
    /* private mode: still count */
  }
  void fetch(`/api/ads/${id}/view`, { method: "POST", keepalive: true }).catch(() => null);
}

/**
 * Ad banner that turns through several ads in a loop (admin-set seconds, or swipe / dots).
 * Each ad's view is counted once per visit, when it is the one on screen.
 */
export function AdCarousel({ ads, className, seconds = 6 }: { ads: AdView[]; className?: string; seconds?: number }) {
  const everyMs = Math.max(3, seconds) * 1000;
  const t = useT();
  const [i, setI] = useState(0);
  const [onScreen, setOnScreen] = useState(false);
  const [paused, setPaused] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const n = ads.length;

  // is the banner on screen?
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => setOnScreen(es.some((e) => e.isIntersecting && e.intersectionRatio >= 0.5)), { threshold: [0, 0.5, 1] });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // count the ad being shown
  useEffect(() => {
    if (onScreen && !document.hidden && ads[i]) countView(ads[i].id);
  }, [onScreen, i, ads]);

  // turn to the next ad
  useEffect(() => {
    if (n < 2 || paused || !onScreen) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setTimeout(() => setI((x) => (x + 1) % n), everyMs);
    return () => window.clearTimeout(id);
  }, [i, n, paused, onScreen, everyMs]);

  return (
    <div
      ref={box}
      className={cn("relative mx-auto w-full max-w-4xl", className)}
      data-testid="ad-carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onPointerDown={(e) => {
        swipe.current = { x: e.clientX, y: e.clientY };
        swiped.current = false;
      }}
      onClickCapture={(e) => {
        // a swipe changes the ad, it doesn't open it
        if (swiped.current) {
          e.preventDefault();
          swiped.current = false;
        }
      }}
      onPointerUp={(e) => {
        const s = swipe.current;
        swipe.current = null;
        if (!s || n < 2) return;
        const dx = e.clientX - s.x;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - s.y)) {
          swiped.current = true;
          setI((x) => (x + (dx < 0 ? 1 : n - 1)) % n);
        }
      }}
    >
      <div className="relative overflow-hidden rounded-xl border border-qcm-line bg-card shadow-sm dark:border-white/10">
        <div className="flex transition-transform duration-500 ease-out motion-reduce:transition-none" style={{ transform: `translateX(-${i * 100}%)` }}>
          {ads.map((ad, k) => {
            const src = `/api/ads/${ad.id}/image?v=${encodeURIComponent(ad.v.slice(-24))}`;
            return (
              <a
                key={ad.id}
                href={`/api/ads/${ad.id}/click`}
                target="_blank"
                rel="sponsored noopener"
                className={cn("block w-full shrink-0", ad.hasMobile ? "aspect-[3/1] sm:aspect-[6/1]" : "aspect-[6/1]")}
                aria-hidden={k !== i}
                tabIndex={k === i ? 0 : -1}
                draggable={false}
                data-testid="ad-link"
                data-ad={ad.id}
                data-active={k === i ? "1" : "0"}
              >
                <picture>
                  {ad.hasMobile && <source media="(max-width: 640px)" srcSet={`${src}&m=1`} />}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={ad.alt} loading={k === 0 ? "eager" : "lazy"} draggable={false} className="block h-full w-full object-cover" />
                </picture>
              </a>
            );
          })}
        </div>
        <span className="pointer-events-none absolute right-1.5 top-1.5 rounded bg-black/55 px-1 py-px text-[9px] font-semibold uppercase leading-none tracking-wide text-white">
          <T>Ad</T>
        </span>
      </div>
      {n > 1 && (
        <div className="mt-1.5 flex justify-center gap-1.5" role="tablist">
          {ads.map((ad, k) => (
            <button
              key={ad.id}
              type="button"
              role="tab"
              aria-selected={k === i}
              aria-label={t("Ad {n} of {total}", { n: k + 1, total: n })}
              onClick={() => setI(k)}
              className={cn("h-1.5 rounded-full transition-all", k === i ? "w-5 bg-qcm-blue" : "w-1.5 bg-black/20 dark:bg-white/25")}
              data-testid="ad-dot"
            />
          ))}
        </div>
      )}
    </div>
  );
}
