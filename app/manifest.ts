import type { MetadataRoute } from "next";

/** Lets students install Bimaristan on their phone ("Add to Home Screen"). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Bimaristan",
    short_name: "Bimaristan",
    description: "Courses, QCM bank and flashcards for Algerian medical students.",
    id: "/dashboard",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f5f5f5",
    theme_color: "#ffffff",
    lang: "en",
    categories: ["education", "medical"],
    icons: [
      ...[48, 72, 96, 128, 144, 152, 192, 256, 384, 512].map((s) => ({
        src: `/icons/icon-${s}.png`,
        sizes: `${s}x${s}`,
        type: "image/png",
        purpose: "any" as const,
      })),
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "New QCM session", url: "/dashboard/qcm/new", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Flashcards", url: "/dashboard/flashcards/revision", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
