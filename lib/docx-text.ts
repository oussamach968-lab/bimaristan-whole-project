/**
 * Reads the text of a Word (.docx) file in the browser, without any library.
 * A .docx is a zip file; we read word/document.xml (and numbering.xml so that
 * automatic Word numbering "1." / "a)" is kept as text).
 */

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function readZipEntries(buf: ArrayBuffer, wanted: string[]): Promise<Record<string, string>> {
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  // End of central directory record
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("This file is not a valid Word (.docx) document.");
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const out: Record<string, string> = {};
  const dec = new TextDecoder("utf-8");
  for (let n = 0; n < count; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) break;
    const method = view.getUint16(p + 10, true);
    const compSize = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const localOff = view.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (!wanted.includes(name)) continue;
    const lNameLen = view.getUint16(localOff + 26, true);
    const lExtraLen = view.getUint16(localOff + 28, true);
    const start = localOff + 30 + lNameLen + lExtraLen;
    const raw = bytes.subarray(start, start + compSize);
    const data = method === 0 ? raw : await inflateRaw(raw);
    out[name] = dec.decode(data);
  }
  return out;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, "&");
}

function fmtCounter(fmt: string, n: number): string {
  if (fmt === "lowerLetter") return String.fromCharCode(96 + (((n - 1) % 26) + 1));
  if (fmt === "upperLetter") return String.fromCharCode(64 + (((n - 1) % 26) + 1));
  if (fmt === "bullet" || fmt === "none") return "";
  return String(n);
}

type Level = { fmt: string; text: string; start: number };

function parseNumbering(xml: string): { abstract: Map<string, Map<number, Level>>; nums: Map<string, string> } {
  const abstract = new Map<string, Map<number, Level>>();
  for (const m of xml.matchAll(/<w:abstractNum\b[^>]*w:abstractNumId="(\d+)"[^>]*>([\s\S]*?)<\/w:abstractNum>/g)) {
    const levels = new Map<number, Level>();
    for (const l of m[2].matchAll(/<w:lvl\b[^>]*w:ilvl="(\d+)"[^>]*>([\s\S]*?)<\/w:lvl>/g)) {
      const fmt = /<w:numFmt\b[^>]*w:val="([^"]+)"/.exec(l[2])?.[1] ?? "decimal";
      const text = /<w:lvlText\b[^>]*w:val="([^"]*)"/.exec(l[2])?.[1] ?? "";
      const start = Number(/<w:start\b[^>]*w:val="(\d+)"/.exec(l[2])?.[1] ?? 1);
      levels.set(Number(l[1]), { fmt, text, start });
    }
    abstract.set(m[1], levels);
  }
  const nums = new Map<string, string>();
  for (const m of xml.matchAll(/<w:num\b[^>]*w:numId="(\d+)"[^>]*>([\s\S]*?)<\/w:num>/g)) {
    const a = /<w:abstractNumId\b[^>]*w:val="(\d+)"/.exec(m[2])?.[1];
    if (a) nums.set(m[1], a);
  }
  return { abstract, nums };
}

export async function readDocxText(file: File): Promise<string> {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("Your browser cannot open Word files. Copy the text from Word and paste it instead.");
  }
  const buf = await file.arrayBuffer();
  const files = await readZipEntries(buf, ["word/document.xml", "word/numbering.xml", "word/styles.xml"]);
  const doc = files["word/document.xml"];
  if (!doc) throw new Error("This file is not a valid Word (.docx) document.");
  const numbering = files["word/numbering.xml"] ? parseNumbering(files["word/numbering.xml"]) : null;

  // Numbering that comes from a paragraph style (e.g. "List Number")
  const styleNum = new Map<string, { numId: string; ilvl: number }>();
  if (files["word/styles.xml"]) {
    for (const sm of files["word/styles.xml"].matchAll(/<w:style\b[^>]*w:styleId="([^"]+)"[^>]*>([\s\S]*?)<\/w:style>/g)) {
      const np = /<w:numPr>([\s\S]*?)<\/w:numPr>/.exec(sm[2])?.[1];
      const id = np && /<w:numId\b[^>]*w:val="(\d+)"/.exec(np)?.[1];
      if (np && id) styleNum.set(sm[1], { numId: id, ilvl: Number(/<w:ilvl\b[^>]*w:val="(\d+)"/.exec(np)?.[1] ?? 0) });
    }
  }

  const counters = new Map<string, number[]>(); // numId -> counters per level
  const lines: string[] = [];

  for (const pm of doc.matchAll(/<w:p\b[^>]*?(?:\/>|>([\s\S]*?)<\/w:p>)/g)) {
    const body = pm[1] ?? "";
    let text = "";
    for (const tm of body.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:tab\s*\/>|<w:br\b[^>]*\/>|<w:cr\s*\/>/g)) {
      if (tm[0].startsWith("<w:tab")) text += " ";
      else if (tm[0].startsWith("<w:br") || tm[0].startsWith("<w:cr")) text += "\n";
      else text += decodeEntities(tm[1] ?? "");
    }
    let prefix = "";
    let numId = /<w:numPr>[\s\S]*?<w:numId\b[^>]*w:val="(\d+)"/.exec(body)?.[1];
    let ilvl = Number(/<w:numPr>[\s\S]*?<w:ilvl\b[^>]*w:val="(\d+)"/.exec(body)?.[1] ?? 0);
    if (!numId) {
      const sid = /<w:pStyle\b[^>]*w:val="([^"]+)"/.exec(body)?.[1];
      const sn = sid ? styleNum.get(sid) : undefined;
      if (sn) { numId = sn.numId; ilvl = sn.ilvl; }
    }
    if (numId && numId !== "0" && numbering) {
      const abs = numbering.nums.get(numId);
      const levels = abs ? numbering.abstract.get(abs) : undefined;
      const lvl = levels?.get(ilvl);
      if (lvl) {
        const c = counters.get(numId) ?? [];
        c[ilvl] = (c[ilvl] ?? lvl.start - 1) + 1;
        for (let k = ilvl + 1; k < c.length; k++) c[k] = undefined as unknown as number;
        counters.set(numId, c);
        if (lvl.fmt !== "bullet" && lvl.fmt !== "none") {
          prefix = lvl.text.replace(/%(\d)/g, (_, d) => {
            const li = Number(d) - 1;
            const l2 = levels?.get(li);
            return fmtCounter(l2?.fmt ?? "decimal", c[li] ?? l2?.start ?? 1);
          });
          if (prefix && !/[.):\]\-]$/.test(prefix.trim())) prefix = prefix.trim() + ".";
          prefix += " ";
        }
      }
    }
    lines.push(prefix + text);
  }
  return lines.join("\n");
}
