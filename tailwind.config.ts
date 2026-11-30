import type { Config } from "tailwindcss";

/**
 * Bimaristan design tokens — extracted 1:1 from the Figma file
 * (FgHz9pMKcCWsUVDBHD6isv · "Bimaristan2").
 *
 * Raw values:
 *   primary     #2563EB   CTAs, links, badges, active states
 *   navy        #00174B   QCM card, Premium plan, CTA band
 *   tint        #E5EEFF   feature card, inputs, year pills, Plus plan
 *   periwinkle  #8CA8FF   AI assistant card
 *   surface     #F8F9FE   page background
 *   ink         #1C1B1F   primary text
 *   ink-soft    #1E1729   navbar Signup button
 */
const config: Config = {
  darkMode: ["class"],
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    container: {
      center: true,
      padding: "1.25rem",
      screens: { "2xl": "1440px" },
    },
    extend: {
      colors: {
        // semantic, theme-aware (CSS variables set in globals.css)
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        tint: {
          DEFAULT: "hsl(var(--tint))",
          foreground: "hsl(var(--tint-foreground))",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        primary: {
          DEFAULT: "#2563EB",
          foreground: "#F5F5F5",
        },
        navy: {
          DEFAULT: "#00174B",
          foreground: "#FFFFFF",
        },
        periwinkle: {
          DEFAULT: "#8CA8FF",
          foreground: "#1C1B1F",
        },
        ink: {
          DEFAULT: "#1C1B1F",
          soft: "#1E1729",
        },
        surface: "#F8F9FE",
        // Dashboard-specific tokens (frames 39:14 / 46:242)
        sidebar: "#F0F4FF",       // left rail + search field + progress track
        "dark-card": "#131B2E",   // continue-learning + wallet balance card
        chip: "#C6D5F9",          // icon chips, redeem input, info box
        positive: {
          DEFAULT: "#0FBC5F",     // +stats, success text
          deep: "#036731",        // SUCCESS badge text
        },
        // QCM feature tokens (frames 69:583 / 75:2269)
        qcm: {
          blue: "#0051D5",        // primary action in the QCM flow
          ink: "#0B1C30",         // headings
          muted: "#45464D",       // secondary text
          line: "#C6C6CD",        // card borders
          tintbg: "#EFF4FF",      // selected / header backgrounds
          softbg: "#F8F9FF",      // inputs, list items
          step: "#DCE9FF",        // inactive stepper circle
          teal: "#009485",        // good scores
          danger: "#BA1A1A",      // weak points
          warn: "#F97316",        // medium scores
          cta: "#3C73F4",         // "New Session" card
        },
      },
      fontFamily: {
        sans: ["var(--font-poppins)", "system-ui", "sans-serif"],
        inter: ["var(--font-inter)", "system-ui", "sans-serif"],
        geist: ["var(--font-geist)", "system-ui", "sans-serif"],
      },
      fontSize: {
        // Figma type scale
        "display": ["4.375rem", { lineHeight: "1.15" }], // 70px — hero / login brand
        "cta": ["3rem", { lineHeight: "1.2" }],          // 48px — CTA band
        "section": ["2.5rem", { lineHeight: "1.25" }],   // 40px — section headings
        "feature": ["2.25rem", { lineHeight: "1.3" }],   // 36px — logo / feature titles
        "price": ["2rem", { lineHeight: "1.3" }],        // 32px — prices / auth tabs
        "body-lg": ["1.5rem", { lineHeight: "1.5" }],    // 24px
      },
      borderRadius: {
        DEFAULT: "10px", // Figma cards & buttons
        card: "10px",
        btn: "7px",      // pricing buttons
        pill: "20px",
      },
      boxShadow: {
        card: "0px 0px 4px 0px rgba(0,0,0,0.25)", // Figma drop shadow
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;
