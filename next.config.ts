import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Payment proof photos are sent through a server action (they are shrunk in the browser first).
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  async headers() {
    return [
      {
        // The service worker file must always be re-checked so updates reach phones.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
  images: {
    remotePatterns: [
      // TEMPORARY: Figma MCP asset CDN (links expire ~7 days after export).
      // Run scripts/download-figma-assets.sh, then switch lib/assets.ts to
      // the local /images/* paths and remove this entry.
      { protocol: "https", hostname: "www.figma.com" },
    ],
  },
};

export default nextConfig;
