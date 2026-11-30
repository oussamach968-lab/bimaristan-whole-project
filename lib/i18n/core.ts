import { FR, FR_TPL } from "./fr";

export type Lang = "fr" | "en";
export const LANG_COOKIE = "bm_lang";
export const DEFAULT_LANG: Lang = "fr";

export function asLang(v: unknown): Lang | null {
  return v === "fr" || v === "en" ? v : null;
}

/** The dictionary is keyed by the English text with spaces collapsed. */
function key(s: string) {
  return s.replace(/\s+/g, " ").trim();
}

/**
 * Translate one piece of English interface text. Unknown text is shown as it is,
 * so names, course titles and numbers pass through untouched. Leading / trailing
 * spaces are kept, because JSX text next to a {value} relies on them.
 */
export function translate(lang: Lang, s: string): string {
  if (lang !== "fr" || !s) return s;
  const k = key(s);
  const hit = FR[k] ?? fromTemplate(k);
  if (hit === undefined) return s;
  const lead = /^\s/.test(s) ? " " : "";
  const trail = /\s$/.test(s) ? " " : "";
  return lead + hit + trail;
}

/** Like translate, with {name} placeholders: tf(lang, "{n} questions", { n: 3 }). */
export function tf(lang: Lang, s: string, vars: Record<string, string | number>): string {
  return translate(lang, s).replace(/\{(\w+)\}/g, (m, v) => (v in vars ? String(vars[v]) : m));
}

/** Templates, most specific (longest fixed text) first. */
let compiled: { re: RegExp; fr: string }[] | null = null;
function templates() {
  if (!compiled) {
    compiled = Object.entries(FR_TPL)
      .map(([en, fr]) => {
        // {0} = any text, {#0} = a number
        const parts = en.split(/\{(#?\d+)\}/);
        const order: number[] = [];
        let src = "";
        parts.forEach((p, i) => {
          if (i % 2) {
            order.push(Number(p.replace("#", "")));
            src += p.startsWith("#") ? "(\\d[\\d,.\\s]*?)" : "(.+?)";
          } else src += p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        });
        // a "{1}" right after a word is a plural "s" (or nothing)
        src = src.replace(/(\w)\(\.\+\?\)/g, "$1(s?)");
        const fixed = parts.filter((_, i) => i % 2 === 0).join("").length;
        return { re: new RegExp("^" + src + "$"), fr, order, fixed };
      })
      .sort((a, b) => b.fixed - a.fixed)
      .map(({ re, fr, order }) => ({
        re,
        fr: fr.replace(/\{(\d+)\}/g, (_, n) => "{" + order.indexOf(Number(n)) + "}"),
      }));
  }
  return compiled;
}

function fromTemplate(k: string): string | undefined {
  for (const { re, fr } of templates()) {
    const m = k.match(re);
    if (m) {
      // the changing parts may themselves be interface text ("the previous 7 days")
      const part = (x: string) => FR[x] ?? (x.length > 3 && /[a-z]{3}/i.test(x) ? fromTemplate(x) : undefined) ?? x;
      return fr.replace(/\{(\d+)\}/g, (_, i) => part(m[Number(i) + 1] ?? ""));
    }
  }
  return undefined;
}
