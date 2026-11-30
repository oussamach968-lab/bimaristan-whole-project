"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * Thin progress bar at the top of every page — shows on every navigation,
 * fast or slow. No library needed: uses Next.js router hooks + CSS animation.
 */
export function ProgressBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [visible, setVisible] = useState(false);
  const [width, setWidth] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const grow = useRef<ReturnType<typeof setInterval> | null>(null);

  // Track the previous path so we know when navigation completes.
  const prevPath = useRef(pathname + searchParams.toString());

  useEffect(() => {
    const current = pathname + searchParams.toString();
    if (current === prevPath.current) return; // same page, no animation
    prevPath.current = current;

    // Navigation completed → finish the bar.
    setWidth(100);
    timer.current = setTimeout(() => {
      setVisible(false);
      setWidth(0);
    }, 300);

    return () => {
      if (timer.current) clearTimeout(timer.current);
      if (grow.current) clearInterval(grow.current);
    };
  }, [pathname, searchParams]);

  // Start bar on link click (before navigation completes).
  useEffect(() => {
    function start() {
      if (grow.current) clearInterval(grow.current);
      if (timer.current) clearTimeout(timer.current);
      setWidth(0);
      setVisible(true);
      // Grow to ~85% gradually — snaps to 100% when navigation completes.
      let w = 0;
      grow.current = setInterval(() => {
        w = w < 30 ? w + 8 : w < 60 ? w + 3 : w < 80 ? w + 1 : w < 85 ? w + 0.3 : w;
        setWidth(Math.min(w, 85));
      }, 80);
    }

    const links = document.querySelectorAll("a[href]");
    links.forEach((link) => link.addEventListener("click", start, { passive: true }));
    return () => {
      links.forEach((link) => link.removeEventListener("click", start));
      if (grow.current) clearInterval(grow.current);
    };
  }, [pathname]); // re-attach on each page so new links are covered

  if (!visible) return null;

  return (
    <div
      role="progressbar"
      aria-hidden
      className="pointer-events-none fixed left-0 top-0 z-[9999] h-[3px] bg-qcm-blue transition-all duration-200 ease-out"
      style={{ width: `${width}%` }}
    />
  );
}
