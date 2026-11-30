/**
 * Small, dependency-free helpers for student-written formatted text
 * (notes, flashcards). The editor produces HTML; EVERYTHING is cleaned here
 * before it is stored and again before it is shown, so only a short list of
 * harmless tags and style properties can ever reach a page.
 */

const TAGS = new Set([
  "b", "strong", "i", "em", "u", "s", "strike", "br", "p", "div", "ul", "ol", "li", "span", "sub", "sup",
]);
/** Tags whose whole content is dropped, not just the tag. */
const DROP_CONTENT = /<(script|style|iframe|object|embed|noscript|template)\b[\s\S]*?<\/\1\s*>/gi;

const COLOR = /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\)|[a-z]{3,20})$/i;
const SIZES = new Set(["x-small", "small", "medium", "large", "x-large", "xx-large"]);

function cleanStyle(raw: string): string {
  const out: string[] = [];
  for (const part of raw.split(";")) {
    const i = part.indexOf(":");
    if (i < 0) continue;
    const prop = part.slice(0, i).trim().toLowerCase();
    const val = part.slice(i + 1).trim().toLowerCase();
    if (!val || /[\\<>"'`]|url\(|expression|javascript/i.test(val)) continue;
    if ((prop === "color" || prop === "background-color") && COLOR.test(val)) out.push(`${prop}: ${val}`);
    else if (prop === "font-size" && SIZES.has(val)) out.push(`font-size: ${val}`);
    else if (prop === "font-weight" && /^(bold|normal|[1-9]00)$/.test(val)) out.push(`font-weight: ${val}`);
    else if (prop === "font-style" && /^(italic|normal)$/.test(val)) out.push(`font-style: ${val}`);
    else if (prop === "text-decoration" && /^(underline|line-through|none)( (underline|line-through))?$/.test(val)) out.push(`text-decoration: ${val}`);
    else if (prop === "text-decoration-line" && /^(underline|line-through|none)( (underline|line-through))?$/.test(val)) out.push(`text-decoration-line: ${val}`);
  }
  return out.join("; ");
}

const NAMED_FONT_SIZE: Record<string, string> = { "1": "x-small", "2": "small", "3": "medium", "4": "large", "5": "x-large", "6": "xx-large", "7": "xx-large" };

/** Keep only allowed tags and a few safe style properties. */
export function sanitizeRichText(input: string | null | undefined): string {
  if (!input) return "";
  const src = String(input).replace(DROP_CONTENT, "").replace(/<!--[\s\S]*?-->/g, "");
  const tagRe = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g;
  let out = "";
  let last = 0;
  const esc = (t: string) => t.replace(/</g, "&lt;").replace(/>/g, "&gt;");
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(src))) {
    out += esc(src.slice(last, m.index));
    last = m.index + m[0].length;
    const closing = m[1] === "/";
    let tag = m[2].toLowerCase();
    const attrs = m[3] ?? "";
    if (tag === "font") {
      // Older browsers write <font color=".." size="..">; turn it into a span.
      if (closing) { out += "</span>"; continue; }
      const col = /\bcolor\s*=\s*["']?([#a-z0-9(),.\s]+?)["']?(?:\s|$|\/)/i.exec(attrs)?.[1]?.trim();
      const size = /\bsize\s*=\s*["']?([1-7])["']?/i.exec(attrs)?.[1];
      const st = [col && COLOR.test(col.toLowerCase()) ? `color: ${col.toLowerCase()}` : "", size ? `font-size: ${NAMED_FONT_SIZE[size]}` : ""].filter(Boolean).join("; ");
      out += st ? `<span style="${st}">` : "<span>";
      continue;
    }
    if (tag === "mark") tag = "span";
    if (!TAGS.has(tag)) continue;
    if (closing) { if (tag !== "br") out += `</${tag}>`; continue; }
    if (tag === "br") { out += "<br>"; continue; }
    const sm = /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
    const style = sm ? cleanStyle(sm[1] ?? sm[2] ?? "") : "";
    out += style && tag !== "ul" && tag !== "ol" ? `<${tag} style="${style}">` : `<${tag}>`;
  }
  out += esc(src.slice(last));
  return out;
}

const HAS_MARKUP = /<\/?(b|strong|i|em|u|s|strike|br|p|div|ul|ol|li|span|sub|sup|font|mark)\b/i;

/** Old notes and cards are plain text; new ones are HTML. */
export function isRichHtml(s: string | null | undefined): boolean {
  return !!s && HAS_MARKUP.test(s);
}

const escapeText = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** HTML that is safe to put in dangerouslySetInnerHTML. */
export function richToHtml(s: string | null | undefined): string {
  if (!s) return "";
  if (isRichHtml(s)) return sanitizeRichText(s);
  return escapeText(s).replace(/\r\n/g, "\n").replace(/\n/g, "<br>");
}

/** Visible text only (for length checks, empty checks and search). */
export function richToText(s: string | null | undefined): string {
  if (!s) return "";
  if (!isRichHtml(s)) return s.trim();
  return sanitizeRichText(s)
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/(p|li|div)\s*>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export const RICH_MAX_HTML = 20000;

/**
 * Server-side clean-up for a value coming from the editor.
 * Returns the HTML to store ("" if there is no visible text) and its visible length.
 */
export function cleanRichInput(input: unknown): { html: string; text: string } {
  const raw = String(input ?? "").replace(/\r\n/g, "\n").slice(0, RICH_MAX_HTML + 1);
  if (!isRichHtml(raw)) {
    const t = raw.trim();
    return { html: t, text: t };
  }
  const html = sanitizeRichText(raw).trim();
  const text = richToText(html);
  return { html: text ? html : "", text };
}
