/** Detect a thumbnail/video URL kind and produce an embeddable URL when possible. */
export type ThumbKind =
  | { type: "youtube"; embedUrl: string }
  | { type: "vimeo"; embedUrl: string }
  | { type: "bunny"; embedUrl: string }
  | { type: "image"; url: string }
  | { type: "none" };

/** Bunny Stream embed URL, e.g. iframe.mediadelivery.net/embed/{libraryId}/{videoGuid}.
 *  Accepts /embed/ or /play/ links (and bare ones) and normalizes to /embed/. */
function bunnyEmbed(u: string): string | null {
  const m = u.match(/mediadelivery\.net\/(?:embed|play)\/([0-9]+)\/([A-Za-z0-9-]+)(\?[^\s]*)?/i);
  if (!m) return null;
  const query = m[3] ?? ""; // keep token/params if the library uses token auth
  return `https://iframe.mediadelivery.net/embed/${m[1]}/${m[2]}${query}`;
}

export function resolveThumb(url: string | null | undefined): ThumbKind {
  const u = (url ?? "").trim();
  if (!u) return { type: "none" };

  const bunny = bunnyEmbed(u);
  if (bunny) return { type: "bunny", embedUrl: bunny };

  const yt = u.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  if (yt) return { type: "youtube", embedUrl: `https://www.youtube.com/embed/${yt[1]}` };

  const vm = u.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vm) return { type: "vimeo", embedUrl: `https://player.vimeo.com/video/${vm[1]}` };

  if (/^https?:\/\//i.test(u)) return { type: "image", url: u };
  return { type: "none" };
}

/** Canonical video-embed URL for the lesson player: YouTube, Vimeo, Bunny, or raw URL. */
export function toVideoEmbed(url: string): string {
  const u = url.trim();

  const bunny = bunnyEmbed(u);
  if (bunny) return bunny;

  const yt = u.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]+)/);
  if (yt) return `https://www.youtube.com/embed/${yt[1]}`;

  const vm = u.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vm) return `https://player.vimeo.com/video/${vm[1]}`;

  return u;
}
