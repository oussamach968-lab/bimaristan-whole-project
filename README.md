# Bimaristan — Landing + Login (Figma → Next.js)

Pixel implementation of the **Bimaristan2** Figma file (frames `1-2`
Landingpage and `31-531` Login).

## Stack
Next.js 15 (App Router) · TypeScript · Tailwind CSS · shadcn/ui-style
primitives · Lucide icons · Framer Motion · next-themes (dark mode)

## Run
```bash
npm install
npm run dev
```

## Assets (important)
Photos currently load from the temporary Figma export CDN (**expires ~7
days**). Lock them in once:

```bash
bash scripts/download-figma-assets.sh
```
then set `USE_LOCAL_ASSETS = true` in `lib/assets.ts` and delete the
`www.figma.com` remotePattern in `next.config.ts`.

Icons (school, quiz, flashcards, brain, play, check, x, arrows) are
rebuilt with Lucide so they stay crisp and inherit theme colors. The
Google "G" is an inline SVG in `components/auth/google-button.tsx`.

## Structure
```
app/
  layout.tsx        Poppins (400–800) + ThemeProvider
  page.tsx          Landing  (Navbar → Hero → Features → Courses → Pricing → CTA)
  login/page.tsx    Split auth screen
components/
  ui/               button / input / label / badge (shadcn-style, Figma variants)
  landing/          navbar, hero, features, courses, course-card, pricing, cta
  auth/             auth-showcase, auth-panel, google-button
  shared/           motion (Reveal + easing), theme-provider, theme-toggle
lib/
  data.ts           courses, plans, nav links (copy verbatim from Figma)
  assets.ts         image source switch (remote Figma ↔ /public/images)
```

## Design tokens
See `tailwind.config.ts` — primary `#2563EB`, navy `#00174B`, tint
`#E5EEFF`, periwinkle `#8CA8FF`, surface `#F8F9FE`, ink `#1C1B1F`;
radii 10/20/7px; card shadow `0 0 4px rgba(0,0,0,.25)`; full Poppins
type scale (70/48/40/36/32/24/20/18/15/14).

Dark mode: the Figma file is light-only, so the dark theme is derived
(navy-tinted darks via CSS variables in `app/globals.css`); toggle in
the navbar.
