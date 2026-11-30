"use client";

import { useEffect, useRef, useState } from "react";
import { Maximize, Minimize } from "lucide-react";

import { toVideoEmbed } from "@/lib/video-embed";

import { T } from "@/components/i18n/lang-provider";
/** Spots the watermark moves between (percent of the video box). */
const SPOTS: [number, number][] = [
  [8, 10], [58, 14], [30, 42], [62, 62], [10, 74], [40, 22], [70, 36], [18, 50],
];

/**
 * The lesson video with the student's email moving over it, so a screen recording
 * shows who recorded it. Full screen is done on the box around the video (not the
 * video player itself), so the email stays visible in full screen too.
 */
export function ProtectedVideo({ src, title, watermark }: { src: string; title: string; watermark: string | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState(0);
  const [full, setFull] = useState(false);
  const [fallbackFull, setFallbackFull] = useState(false);

  useEffect(() => {
    if (!watermark) return;
    const t = window.setInterval(() => setSpot((s) => (s + 1 + Math.floor(Math.random() * 3)) % SPOTS.length), 9000);
    return () => window.clearInterval(t);
  }, [watermark]);

  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === box.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  async function toggleFull() {
    const el = box.current;
    if (!el) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      return;
    }
    if (fallbackFull) {
      setFallbackFull(false);
      return;
    }
    if (el.requestFullscreen) {
      try {
        await el.requestFullscreen();
        return;
      } catch {
        /* iPhone: no full screen for a box → fill the screen instead */
      }
    }
    setFallbackFull(true);
  }

  const [x, y] = SPOTS[spot];
  const expanded = full || fallbackFull;

  return (
    <div
      ref={box}
      data-testid="lesson-video"
      className={
        fallbackFull
          ? "fixed inset-0 z-[100] flex items-center justify-center bg-black"
          : `relative overflow-hidden bg-black ${expanded ? "flex items-center justify-center" : "aspect-video rounded-xl"}`
      }
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className={expanded ? "relative aspect-video max-h-full w-full" : "absolute inset-0"}>
        <iframe
          src={toVideoEmbed(src)}
          title={title}
          className="size-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
        />
        {watermark && (
          <span
            aria-hidden
            data-testid="video-watermark"
            className="pointer-events-none absolute select-none whitespace-nowrap rounded bg-black/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white/45 transition-all duration-1000 sm:text-xs"
            style={{ left: `${x}%`, top: `${y}%`, textShadow: "0 0 2px rgba(0,0,0,.6)" }}
          >
            {watermark}
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={toggleFull}
        aria-label={expanded ? "Exit full screen" : "Full screen"}
        data-testid="video-fullscreen"
        className="absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded-md bg-black/55 px-2 py-1 text-xs font-semibold text-white hover:bg-black/75"
      >
        {expanded ? <Minimize className="size-4" aria-hidden /> : <Maximize className="size-4" aria-hidden />}
        <span className="hidden sm:inline">{expanded ? <T>{"Exit"}</T> : <T>{"Full screen"}</T>}</span>
      </button>
    </div>
  );
}
