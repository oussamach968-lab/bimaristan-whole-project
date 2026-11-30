import "server-only";
import { createHash } from "node:crypto";

/**
 * Bunny Stream "embed view token authentication".
 *
 * When it is switched on for a video library (Bunny dashboard → Stream → your library →
 * Security → "Embed view token authentication"), a video only plays with a link signed
 * with the library's token key and an expiry time. We sign the link on the server, only
 * for a student who may watch the lesson, so a copied link stops working after a few hours.
 *
 * Settings (Vercel → Environment variables):
 *   BUNNY_TOKEN_KEY   the library's "Token authentication key"
 *   BUNNY_TOKEN_KEYS  (only if you use several libraries) {"12345":"key1","67890":"key2"}
 * Without a key the links are left as they are (nothing breaks).
 *
 * Signature (Bunny docs): token = SHA256_HEX(token_key + video_id + expires)
 */

const HOURS_VALID = 4;

function keyFor(libraryId: string): string | null {
  const many = process.env.BUNNY_TOKEN_KEYS;
  if (many) {
    try {
      const map = JSON.parse(many) as Record<string, string>;
      if (map[libraryId]) return map[libraryId];
    } catch {
      /* ignore a badly written setting */
    }
  }
  return process.env.BUNNY_TOKEN_KEY || null;
}

/** A signed Bunny embed link (or the link unchanged when it isn't Bunny or no key is set). */
export function signBunnyEmbed(url: string, nowMs = Date.now()): string {
  const m = url.match(/mediadelivery\.net\/(?:embed|play)\/([0-9]+)\/([A-Za-z0-9-]+)(\?[^\s#]*)?/i);
  if (!m) return url;
  const [, libraryId, videoId, query] = m;
  const key = keyFor(libraryId);
  if (!key) return url;
  const expires = Math.floor(nowMs / 1000) + HOURS_VALID * 3600;
  const token = createHash("sha256").update(key + videoId + expires).digest("hex");
  const params = new URLSearchParams((query ?? "").replace(/^\?/, ""));
  params.delete("token");
  params.delete("expires");
  params.set("token", token);
  params.set("expires", String(expires));
  return `https://iframe.mediadelivery.net/embed/${libraryId}/${videoId}?${params.toString()}`;
}
