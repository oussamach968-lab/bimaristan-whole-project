"use client";

import { useEffect, useRef, useState } from "react";

import type { AdView } from "@/lib/ads";
import { T } from "@/components/i18n/lang-provider";

type Place = "dashboard" | "exam_calculator";
type Pick = { ads: AdView[]; seconds: number };

// kept while moving between pages, so the strip doesn't flicker on every page
const cache = new Map<Place, { v: Pick; at: number }>();
const FRESH_MS = 3 * 60 * 1000;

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

/** A slim advertiser strip under the top bar (exam calculator). Loops through its ads. Nothing when none run. */
export function TopAdStrip({ placement }: { placement: Place }) {
  const [pick, setPick] = useState<Pick>(() => cache.get(placement)?.v ?? { ads: [], seconds: 6 });
  const [i, setI] = useState(0);
  const [onScreen, setOnScreen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { ads, seconds } = pick;
  const n = ads.length;

  useEffect(() => {
    const c = cache.get(placement);
    if (c && Date.now() - c.at < FRESH_MS) return;
    let alive = true;
    fetch(`/api/ads/pick?p=${placement}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { ads: [], seconds: 6 }))
      .then((j: Pick) => {
        const v = { ads: Array.isArray(j.ads) ? j.ads : [], seconds: Number(j.seconds) || 6 };
        cache.set(placement, { v, at: Date.now() });
        if (alive) setPick(v);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [placement]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => setOnScreen(es.some((e) => e.isIntersecting && e.intersectionRatio >= 0.5)), { threshold: [0, 0.5, 1] });
    io.observe(el);
    return () => io.disconnect();
  }, [n]);

  useEffect(() => {
    if (onScreen && !document.hidden && ads[i]) countView(ads[i].id);
  }, [onScreen, i, ads]);

  useEffect(() => {
    if (n < 2 || !onScreen) return;
    const id = window.setTimeout(() => setI((x) => (x + 1) % n), Math.max(3, seconds) * 1000);
    return () => window.clearTimeout(id);
  }, [i, n, onScreen, seconds]);

  if (!n) return null;
  return (
    <div ref={ref} className="relative h-[50px] overflow-hidden border-t border-qcm-line bg-neutral-100 dark:border-white/10 dark:bg-neutral-900 sm:h-[60px]" data-testid="ad-slot">
      {ads.map((ad, k) => {
        const src = `/api/ads/${ad.id}/image?v=${encodeURIComponent(ad.v.slice(-24))}`;
        return (
          <a
            key={ad.id}
            href={`/api/ads/${ad.id}/click`}
            target="_blank"
            rel="sponsored noopener"
            aria-hidden={k !== i}
            tabIndex={k === i ? 0 : -1}
            className={`absolute inset-0 flex items-center justify-center transition-opacity duration-500 ${k === i ? "opacity-100" : "pointer-events-none opacity-0"}`}
            data-testid="ad-link"
            data-ad={ad.id}
            data-active={k === i ? "1" : "0"}
          >
            <picture className="contents">
              {ad.hasMobile && <source media="(max-width: 640px)" srcSet={`${src}&m=1`} />}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={ad.alt} loading={k === 0 ? "eager" : "lazy"} className="block h-full w-auto max-w-full object-contain" />
            </picture>
          </a>
        );
      })}
      <span className="pointer-events-none absolute right-1 top-1 rounded bg-black/55 px-1 py-px text-[9px] font-semibold uppercase leading-none tracking-wide text-white">
        <T>Ad</T>
      </span>
    </div>
  );
}
