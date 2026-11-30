/**
 * Drawn artwork for the landing page and the sign-in screens.
 * Pure SVG: nothing to download, so it appears instantly and never expires.
 */

const ECG =
  "M0 120 H90 l14 -10 l12 10 H170 l12 14 l16 -92 l20 130 l14 -52 l10 0 H300 l12 -9 l12 9 H430 l12 14 l16 -84 l20 120 l14 -50 H640 l12 -9 l12 9 H800";

function Defs({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#1e4fd8" />
        <stop offset="0.55" stopColor="#123a9e" />
        <stop offset="1" stopColor="#0a1f55" />
      </linearGradient>
      <radialGradient id={`${id}-glow`} cx="0.82" cy="0.14" r="0.7">
        <stop offset="0" stopColor="#7fb0ff" stopOpacity="0.55" />
        <stop offset="1" stopColor="#7fb0ff" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={`${id}-glow2`} cx="0.12" cy="0.95" r="0.6">
        <stop offset="0" stopColor="#14b8a6" stopOpacity="0.38" />
        <stop offset="1" stopColor="#14b8a6" stopOpacity="0" />
      </radialGradient>
      <linearGradient id={`${id}-line`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
        <stop offset="0.25" stopColor="#ffffff" stopOpacity="0.95" />
        <stop offset="0.75" stopColor="#7fe3d6" stopOpacity="0.95" />
        <stop offset="1" stopColor="#7fe3d6" stopOpacity="0" />
      </linearGradient>
      <pattern id={`${id}-dots`} width="26" height="26" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1.3" fill="#ffffff" fillOpacity="0.14" />
      </pattern>
    </defs>
  );
}

/** Landing page hero (519 × 474 frame). */
export function HeroArt({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 519 474"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label="Bimaristan medical education"
      className={className}
    >
      <Defs id="ha" />
      <rect width="519" height="474" fill="url(#ha-bg)" />
      <rect width="519" height="474" fill="url(#ha-dots)" />
      <rect width="519" height="474" fill="url(#ha-glow)" />
      <rect width="519" height="474" fill="url(#ha-glow2)" />

      {/* rings */}
      <g fill="none" stroke="#ffffff" strokeOpacity="0.16">
        <circle cx="262" cy="196" r="64" />
        <circle cx="262" cy="196" r="108" />
        <circle cx="262" cy="196" r="156" strokeDasharray="3 9" />
        <circle cx="262" cy="196" r="208" strokeOpacity="0.08" />
      </g>

      {/* medical cross */}
      <g transform="translate(262 196)">
        <circle r="54" fill="#ffffff" fillOpacity="0.12" />
        <circle r="54" fill="none" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="1.5" />
        <rect x="-8.5" y="-28" width="17" height="56" rx="5" fill="#ffffff" />
        <rect x="-28" y="-8.5" width="56" height="17" rx="5" fill="#ffffff" />
      </g>

      {/* heartbeat */}
      <g transform="translate(-140 318) scale(0.95 1)">
        <path d={ECG} fill="none" stroke="#ffffff" strokeOpacity="0.38" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <path
          d={ECG}
          fill="none"
          stroke="url(#ha-line)"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="ecg-draw"
          pathLength={1}
        />
      </g>

      <g fill="#ffffff" fillOpacity="0.55">
        <circle cx="62" cy="64" r="3" />
        <circle cx="452" cy="92" r="4" />
        <circle cx="478" cy="388" r="3" />
        <circle cx="40" cy="410" r="4" />
      </g>
    </svg>
  );
}

/** Left half of the sign-in screens (portrait, fills its column). */
export function ShowcaseArt({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 720 960"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
      className={className}
    >
      <Defs id="sa" />
      <rect width="720" height="960" fill="url(#sa-bg)" />
      <rect width="720" height="960" fill="url(#sa-dots)" />
      <rect width="720" height="960" fill="url(#sa-glow)" />
      <rect width="720" height="960" fill="url(#sa-glow2)" />

      <g fill="none" stroke="#ffffff" strokeOpacity="0.14">
        <circle cx="400" cy="330" r="90" />
        <circle cx="400" cy="330" r="150" />
        <circle cx="400" cy="330" r="220" strokeDasharray="3 9" />
        <circle cx="400" cy="330" r="300" strokeOpacity="0.08" />
      </g>

      <g transform="translate(400 330)">
        <circle r="74" fill="#ffffff" fillOpacity="0.12" />
        <circle r="74" fill="none" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="1.6" />
        <rect x="-11" y="-38" width="22" height="76" rx="6" fill="#ffffff" />
        <rect x="-38" y="-11" width="76" height="22" rx="6" fill="#ffffff" />
      </g>

      {[0, 1].map((k) => (
        <g key={k} transform={`translate(${-60 - k * 120} ${440 + k * 110}) scale(1 ${1 - k * 0.25})`} opacity={1 - k * 0.45}>
          <path d={ECG} fill="none" stroke="#ffffff" strokeOpacity="0.38" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path
            d={ECG}
            fill="none"
            stroke="url(#sa-line)"
            strokeWidth="3.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="ecg-draw"
            pathLength={1}
          />
        </g>
      ))}
    </svg>
  );
}
