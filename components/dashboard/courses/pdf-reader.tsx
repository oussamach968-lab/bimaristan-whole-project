"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  BookmarkCheck,
  Eraser,
  Highlighter,
  ChevronDown,
  ChevronUp,
  Loader2,
  Moon,
  MousePointer2,
  Paintbrush,
  Pencil,
  PanelLeft,
  PenLine,
  Search,
  StickyNote,
  Trash2,
  Underline,
  Undo2,
  WifiOff,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { T, useT } from "@/components/i18n/lang-provider";

/* ----------------------------------- types ----------------------------------- */

type PdfDoc = {
  numPages: number;
  getPage: (n: number) => Promise<PdfPage>;
  destroy: () => Promise<void>;
};
type PdfViewport = { width: number; height: number; convertToViewportPoint?: (x: number, y: number) => number[] };
type PdfTextItem = { str?: string; transform?: number[]; width?: number; height?: number };
type PdfPage = {
  getViewport: (o: { scale: number }) => PdfViewport;
  getTextContent?: () => Promise<{ items: PdfTextItem[] }>;
  render: (o: { canvasContext: CanvasRenderingContext2D; viewport: { width: number; height: number } }) => { promise: Promise<void>; cancel: () => void };
};

export type AnnKind = "highlight" | "note" | "underline" | "pen" | "marker";
export type Color = "yellow" | "green" | "pink" | "blue" | "red" | "black";
export type Annotation = {
  id: string;
  page: number;
  kind: AnnKind;
  x: number;
  y: number;
  w: number;
  h: number;
  color: Color;
  text: string | null;
  points?: number[][] | null;
};

/** What is being read: a lesson PDF or an ebook chapter. */
export type ReaderDoc = { kind: "lesson" | "book"; id: string };

/** A new highlight / note / drawing, before it is saved. */
export type NewAnnotation = Omit<Annotation, "id" | "text"> & { text?: string | null };

/** Where highlights and notes are saved (the server, or the phone for an offline copy). */
export type AnnStore = {
  add: (a: NewAnnotation) => Promise<Annotation | null>;
  remove: (id: string) => Promise<void>;
  setText: (id: string, text: string | null) => Promise<boolean>;
};

/** Reading a chapter saved on the phone (no internet needed). */
export type OfflineSource = {
  /** Lets the student keep adding notes offline (kept on the phone, sent when back online). */
  store?: AnnStore;
  bytes: Uint8Array;
  annotations: Annotation[];
  lastPage?: number;
  bookmarks?: number[];
  /** Remember the page / bookmarks on the phone. */
  onState?: (s: { lastPage: number; bookmarks: number[] }) => void;
};

type Tool = "none" | "highlight" | "marker" | "underline" | "pen" | "note" | "eraser";
type Panel = "pages" | "notes" | "bookmarks";

const HL: Record<Color, string> = {
  yellow: "rgba(250, 204, 21, 0.38)",
  green: "rgba(74, 222, 128, 0.35)",
  pink: "rgba(244, 114, 182, 0.35)",
  blue: "rgba(96, 165, 250, 0.35)",
  red: "rgba(239, 68, 68, 0.3)",
  black: "rgba(15, 23, 42, 0.25)",
};
/** The smooth highlighter's ink (drawn see-through, so the text stays readable). */
const HL_SOLID: Record<Color, string> = { yellow: "#fde047", green: "#4ade80", pink: "#f472b6", blue: "#60a5fa", red: "#f87171", black: "#94a3b8" };
const DOT: Record<Color, string> = { yellow: "#facc15", green: "#22c55e", pink: "#ec4899", blue: "#3b82f6", red: "#ef4444", black: "#0f172a" };
const COLORS: Color[] = ["yellow", "green", "pink", "blue", "red", "black"];

const urls = (doc: ReaderDoc) =>
  doc.kind === "lesson"
    ? { file: `/dashboard/courses/lesson-file/${doc.id}`, stream: `/dashboard/courses/lesson-stream/${doc.id}`, ann: `/api/lesson-files/${doc.id}/annotations` }
    : { file: `/dashboard/books/chapter-file/${doc.id}`, stream: `/dashboard/books/chapter-stream/${doc.id}`, ann: `/api/book-chapters/${doc.id}/annotations` };

/** How the pages look: normal, warm paper, or dark (easier at night). */
type ReadMode = "light" | "sepia" | "night";
const MODE_FILTER: Record<ReadMode, string | undefined> = {
  light: undefined,
  sepia: "sepia(0.45) brightness(0.97) contrast(0.95)",
  night: "invert(0.9) hue-rotate(180deg) brightness(0.95)",
};
const MODE_KEY = "bimaristan:reader-mode";

/** A search hit: the page and the boxes to light up (0..1 of the page). */
type Hit = { page: number; rects: { x: number; y: number; w: number; h: number }[] };
/** Lower-case and without accents, one character for one character (so positions still match). */
const fold = (t: string) => Array.from(t, (ch) => (ch.normalize("NFD")[0] ?? ch).toLowerCase()).join("");

const num = (a: Annotation): Annotation => ({ ...a, x: Number(a.x), y: Number(a.y), w: Number(a.w), h: Number(a.h) });

/** Highlights / notes saved on the server for this document. */
function serverStore(doc: ReaderDoc): AnnStore {
  const u = urls(doc).ann;
  return {
    add: async (a) => {
      const r = await fetch(u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(a) }).catch(() => null);
      const j = (await r?.json().catch(() => null)) as { ok?: boolean; item?: Annotation } | null;
      return j?.ok && j.item ? num(j.item) : null;
    },
    remove: async (id) => {
      await fetch(`${u}?id=${id}`, { method: "DELETE" }).catch(() => {});
    },
    setText: async (id, text) => {
      const r = await fetch(`${u}?id=${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: text ?? "" }) }).catch(() => null);
      return !!r?.ok;
    },
  };
}

/** Marks drawn in this session get a temporary id at once (the saved id is looked up later). */
const UI_ID = "ui-";
const newUiId = () => `${UI_ID}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** The box around a free-hand stroke (for its note badge and the notes list). */
export function strokeBox(points: number[][]): { x: number; y: number; w: number; h: number } {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** A smooth curve through the points (rounded corners instead of a broken line). */
function smoothPath(pts: number[][]): string {
  if (pts.length < 3) return `M${pts.map((p) => p.join(",")).join(" L")}`;
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
    d += ` Q${pts[i][0]},${pts[i][1]} ${mx},${my}`;
  }
  const l = pts[pts.length - 1];
  return d + ` L${l[0]},${l[1]}`;
}

/* --------------------------------- opening ---------------------------------- */

class ReaderError extends Error {}

type RangeTransport = { requestDataRange: (begin: number, end: number) => void; onDataRange: (begin: number, chunk: Uint8Array) => void; abort: () => void };
type PdfJs = {
  GlobalWorkerOptions: { workerSrc: string };
  PDFDataRangeTransport: new (length: number, initialData: Uint8Array | null) => RangeTransport;
  getDocument: (o: Record<string, unknown>) => { promise: Promise<PdfDoc>; destroy: () => Promise<void> };
};

/** Download a PDF ourselves (so a real reason can be shown if it fails). */
export async function fetchPdfBytes(url: string, onProgress?: (pct: number) => void): Promise<Uint8Array> {
  const res = await fetch(url, { cache: "no-store" }).catch(() => null);
  if (!res) throw new ReaderError("We couldn't download this file. Check your connection and try again.");
  if (!res.ok) {
    const msg = (await res.text().catch(() => "")).trim();
    throw new ReaderError(msg && msg.length < 200 && !msg.startsWith("<") ? msg : `This file couldn't be downloaded (error ${res.status}). Please try again.`);
  }
  let bytes: Uint8Array;
  const total = Number(res.headers.get("content-length")) || 0;
  if (onProgress && total > 0 && res.body) {
    // read it piece by piece to show how much is downloaded
    const reader = res.body.getReader();
    const parts: Uint8Array[] = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read().catch(() => ({ done: true, value: undefined }));
      if (done || !value) break;
      parts.push(value);
      got += value.length;
      onProgress(Math.min(99, Math.floor((got / total) * 100)));
    }
    if (got < total) throw new ReaderError("The download stopped. Check your connection and try again.");
    bytes = new Uint8Array(got);
    let at = 0;
    for (const p of parts) {
      bytes.set(p, at);
      at += p.length;
    }
  } else bytes = new Uint8Array(await res.arrayBuffer());
  if (!new TextDecoder("latin1").decode(bytes.slice(0, 1024)).includes("%PDF-")) {
    throw new ReaderError("This file isn't a readable PDF. Please tell your instructor.");
  }
  return bytes;
}

/**
 * Open PDF bytes with pdf.js. pdf.js normally reads in a background worker; if that worker
 * can't start on this browser / host, it reads the file on the page instead.
 */
async function openPdfBytes(bytes: Uint8Array): Promise<PdfDoc> {
  return openPdfSource(() => ({ data: bytes.slice() }), 20000);
}

/**
 * Is page-by-page reading possible for this file? (Asks for the first 1 KB only.)
 * "ok": yes. "fallback": use the whole-file download. A message: can't be opened at all.
 */
async function probeStream(url: string): Promise<{ ok: true; length: number; head: Uint8Array } | { ok: false; fatal: string | null }> {
  // the first 64 KB: enough to check it is a PDF, and the reader starts with them
  const res = await fetch(url, { headers: { Range: "bytes=0-65535" }, cache: "no-store" }).catch(() => null);
  if (!res) return { ok: false, fatal: null };
  if (res.status === 401 || res.status === 403) {
    const msg = (await res.text().catch(() => "")).trim();
    return { ok: false, fatal: msg && msg.length < 200 && !msg.startsWith("<") ? msg : "You can't open this file." };
  }
  if (res.status !== 206) return { ok: false, fatal: null };
  const total = Number((res.headers.get("content-range") ?? "").split("/")[1]);
  const head = new Uint8Array(await res.arrayBuffer().catch(() => new ArrayBuffer(0)));
  if (!new TextDecoder("latin1").decode(head.slice(0, 1024)).includes("%PDF-") || !(total > 0)) return { ok: false, fatal: null };
  return { ok: true, length: total, head };
}

/**
 * Open a PDF from its address, downloading only the pieces needed for the pages shown
 * (each piece is asked for here, with a few tries when the connection is weak).
 */
async function openPdfRange(url: string, length: number, head: Uint8Array): Promise<PdfDoc> {
  const pdfjs = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as unknown as PdfJs;
  return openPdfSource(() => {
    const t = new pdfjs.PDFDataRangeTransport(length, head.slice());
    t.requestDataRange = (begin: number, end: number) => {
      const get = async (tries: number): Promise<void> => {
        try {
          const r = await fetch(url, { headers: { Range: `bytes=${begin}-${end - 1}` } });
          if (r.status !== 206 && r.status !== 200) throw new Error(String(r.status));
          let buf = new Uint8Array(await r.arrayBuffer());
          if (r.status === 200) buf = buf.slice(begin, end); // a server that ignores Range sends everything
          t.onDataRange(begin, buf);
        } catch {
          if (tries < 4) {
            await new Promise((ok) => setTimeout(ok, 800 * (tries + 1) ** 2));
            return get(tries + 1);
          }
        }
      };
      void get(0);
    };
    return { range: t, length, rangeChunkSize: 256 * 1024, disableAutoFetch: true, disableStream: true };
  }, 45000);
}

async function openPdfSource(source: () => Record<string, unknown>, firstTimeout: number): Promise<PdfDoc> {
  const pdfjs = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as unknown as PdfJs;
  const open = (timeoutMs: number) => {
    const task = pdfjs.getDocument({ ...source(), isEvalSupported: false });
    return new Promise<PdfDoc>((resolve, reject) => {
      const timer = setTimeout(() => {
        task.destroy().catch(() => {});
        reject(new Error("timeout"));
      }, timeoutMs);
      task.promise.then(
        (d) => { clearTimeout(timer); resolve(d); },
        (e) => { clearTimeout(timer); reject(e); }
      );
    });
  };
  const g = globalThis as { pdfjsWorker?: unknown };
  if (!g.pdfjsWorker) {
    try {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
      return await open(firstTimeout);
    } catch (e) {
      const name = (e as { name?: string } | null)?.name ?? "";
      if (name === "PasswordException") throw new ReaderError("This PDF is password-protected. Please tell your instructor.");
      if (name === "InvalidPDFException") throw new ReaderError("This PDF is damaged and can't be opened. Please tell your instructor.");
      if (name === "MissingPDFException" || name === "UnexpectedResponseException") throw new ReaderError("We couldn't download this file. Check your connection and try again.");
      g.pdfjsWorker = await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs");
    }
  }
  try {
    return await open(60000);
  } catch {
    throw new ReaderError("This PDF couldn't be read. Please tell your instructor.");
  }
}

/* ---------------------------------- reader ----------------------------------- */

/**
 * Reads a lesson PDF or an ebook chapter inside Bimaristan: the student's own copy (his email
 * is printed on every page), with highlights, underlines, pen, notes, bookmarks, a page list
 * and the page where he stopped. No download or print button.
 */
export function PdfReader({
  doc: docRef,
  fileId,
  name,
  watermark,
  onClose,
  offline,
  readOnly = false,
}: {
  doc?: ReaderDoc;
  /** Old way to open a lesson PDF. */
  fileId?: string;
  name: string;
  watermark: string | null;
  onClose: () => void;
  offline?: OfflineSource;
  readOnly?: boolean;
}) {
  const tUi = useT();
  const src: ReaderDoc = docRef ?? { kind: "lesson", id: fileId ?? "" };
  const docKey = `${src.kind}:${src.id}`;
  const canEdit = !readOnly && (!offline || !!offline.store);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const store = useMemo<AnnStore>(() => offline?.store ?? serverStore(src), [docKey, offline?.store]);
  const [pdf, setPdf] = useState<PdfDoc | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoomState] = useState(1);
  // zoom around a point (the middle of the screen, or between the fingers) so what you look at stays in place
  const zoomAnchor = useRef<{ fx: number; fy: number; ox: number; oy: number } | null>(null);
  const zoomRef = useRef(1);
  zoomRef.current = zoom;
  const zoomTo = useCallback((next: number, origin?: { x: number; y: number }) => {
    const z = Math.max(0.6, Math.min(3, Math.round(next * 100) / 100));
    const el = scrollerRef.current;
    if (el && z !== zoomRef.current) {
      const ox = origin?.x ?? el.clientWidth / 2;
      const oy = origin?.y ?? el.clientHeight / 2;
      zoomAnchor.current = { fx: (el.scrollLeft + ox) / Math.max(1, el.scrollWidth), fy: (el.scrollTop + oy) / Math.max(1, el.scrollHeight), ox, oy };
    }
    setZoomState(z);
  }, []);
  const setZoom = (fn: (z: number) => number) => zoomTo(fn(zoomRef.current));
  const [tool, setTool] = useState<Tool>("none");
  const [color, setColor] = useState<Color>("yellow");
  const [items, setItems] = useState<Annotation[]>(offline ? offline.annotations.map(num) : []);
  const [width, setWidth] = useState(800);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [current, setCurrent] = useState(1);
  const [bookmarks, setBookmarks] = useState<number[]>(offline?.bookmarks ?? []);
  const [resumeAt, setResumeAt] = useState<number | null>(null);
  const [loadPct, setLoadPct] = useState<number | null>(null);
  const [mode, setMode] = useState<ReadMode>("light");
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [hitAt, setHitAt] = useState(0);
  const [searching, setSearching] = useState<{ page: number; of: number } | null>(null);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpTo, setJumpTo] = useState("");
  const textCache = useRef(new Map<number, { text: string; spans: { start: number; end: number; rect: Hit["rects"][number] }[] }>());
  const searchRun = useRef(0);
  const lastQuery = useRef("");
  const currentRef = useRef(1);
  const scroller = useRef<HTMLDivElement>(null);
  const scrollerRef = scroller;
  const pagesBox = useRef<HTMLDivElement>(null);
  const pageEls = useRef(new Map<number, HTMLDivElement>());
  const ratios = useRef(new Map<number, number>());
  const stateLoaded = useRef(false);

  // open the PDF, my notes and where I stopped
  useEffect(() => {
    let alive = true;
    let loaded: PdfDoc | null = null;
    (async () => {
      try {
        if (offline) loaded = await openPdfBytes(offline.bytes);
        else {
          // page by page when possible: the first pages show without downloading the whole file
          const probe = await probeStream(urls(src).stream);
          if (!probe.ok && probe.fatal) throw new ReaderError(probe.fatal);
          if (probe.ok) {
            try {
              loaded = await openPdfRange(urls(src).stream, probe.length, probe.head);
            } catch (e) {
              if (e instanceof ReaderError) throw e;
              loaded = null;
            }
          }
          if (!loaded) {
            setLoadPct(0);
            const bytes = await fetchPdfBytes(urls(src).file, (pct) => alive && setLoadPct(pct));
            loaded = await openPdfBytes(bytes);
          }
        }
        if (alive) setPdf(loaded);
        else loaded.destroy().catch(() => {});
      } catch (e) {
        if (alive) setError(e instanceof ReaderError ? e.message : "This file couldn't be opened. Check your connection and try again.");
      }
    })();
    if (offline) {
      setResumeAt(offline.lastPage && offline.lastPage > 1 ? offline.lastPage : null);
      stateLoaded.current = true;
    } else {
      fetch(urls(src).ann, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .then((j: { items?: Annotation[] }) => alive && setItems((j.items ?? []).map(num)))
        .catch(() => {});
      fetch(`/api/reader-state?doc=${encodeURIComponent(docKey)}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { lastPage?: number; bookmarks?: number[] } | null) => {
          if (!alive) return;
          if (j?.bookmarks) setBookmarks(j.bookmarks);
          if (j?.lastPage && j.lastPage > 1) setResumeAt(j.lastPage);
          stateLoaded.current = true;
        })
        .catch(() => (stateLoaded.current = true));
    }
    return () => {
      alive = false;
      loaded?.destroy().catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docKey]);

  // after a zoom: put the same spot back under the eyes / fingers
  useLayoutEffect(() => {
    const a = zoomAnchor.current;
    const el = scroller.current;
    if (!a || !el) return;
    zoomAnchor.current = null;
    el.scrollTop = a.fy * el.scrollHeight - a.oy;
    el.scrollLeft = a.fx * el.scrollWidth - a.ox;
  }, [zoom]);

  // pinch with two fingers (phone / tablet) and Ctrl + wheel or trackpad pinch (computer)
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let pinch: { d0: number; z0: number; x: number; y: number; s: number } | null = null;
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const mid = (t: TouchList) => {
      const r = el.getBoundingClientRect();
      return { x: (t[0].clientX + t[1].clientX) / 2 - r.left, y: (t[0].clientY + t[1].clientY) / 2 - r.top };
    };
    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      const m = mid(e.touches);
      pinch = { d0: dist(e.touches), z0: zoomRef.current, x: m.x, y: m.y, s: 1 };
      const box = pagesBox.current;
      if (box) box.style.transformOrigin = `${el.scrollLeft + m.x}px ${el.scrollTop + m.y}px`;
    };
    const onMove = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const z = Math.max(0.6, Math.min(3, (pinch.z0 * dist(e.touches)) / pinch.d0));
      pinch.s = z / pinch.z0;
      // while the fingers move, the pages are only stretched (instant); drawn sharp at the end
      if (pagesBox.current) pagesBox.current.style.transform = `scale(${pinch.s})`;
    };
    const onEnd = (e: TouchEvent) => {
      if (!pinch || e.touches.length >= 2) return;
      const p = pinch;
      pinch = null;
      if (pagesBox.current) pagesBox.current.style.transform = "";
      if (Math.abs(p.s - 1) > 0.02) zoomTo(p.z0 * p.s, { x: p.x, y: p.y });
    };
    let wheelAcc = 1;
    let wheelTimer: ReturnType<typeof setTimeout> | null = null;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault(); // no zoom of the whole website
      const r = el.getBoundingClientRect();
      wheelAcc *= Math.exp(-e.deltaY / 300);
      const at = { x: e.clientX - r.left, y: e.clientY - r.top };
      if (wheelTimer) clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => {
        zoomTo(zoomRef.current * wheelAcc, at);
        wheelAcc = 1;
      }, 60);
    };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", onEnd);
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
      el.removeEventListener("wheel", onWheel);
      if (wheelTimer) clearTimeout(wheelTimer);
    };
  }, [zoomTo]);

  // the reading mode (normal / sepia / night) is remembered on this device
  useEffect(() => {
    try {
      const m = window.localStorage.getItem(MODE_KEY);
      if (m === "sepia" || m === "night") setMode(m);
    } catch {
      /* not available */
    }
  }, []);
  const nextMode = () =>
    setMode((m) => {
      const n: ReadMode = m === "light" ? "sepia" : m === "sepia" ? "night" : "light";
      try {
        window.localStorage.setItem(MODE_KEY, n);
      } catch {
        /* not available */
      }
      return n;
    });

  // page width follows the screen (and the side panel)
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(260, Math.min(1000, el.clientWidth - 24)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // no save / print shortcuts, Escape closes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && ["s", "p"].includes(e.key.toLowerCase())) e.preventDefault();
      const typing = (e.target as HTMLElement | null)?.closest?.("input, textarea, [contenteditable]");
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z" && !typing) {
        e.preventDefault();
        undoRef.current?.();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (e.key === "Escape") {
        // close the search / page box first, then the reader
        if (searchOpenRef.current || jumpOpenRef.current) {
          setSearchOpen(false);
          setJumpOpen(false);
          return;
        }
        onClose();
        return;
      }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      const n = numPagesRef.current;
      if (!n) return;
      const go = (p: number) => {
        e.preventDefault();
        goToRef.current?.(Math.max(1, Math.min(n, p)));
      };
      if (e.key === "PageDown" || e.key === "ArrowRight") go(currentRef.current + 1);
      else if (e.key === "PageUp" || e.key === "ArrowLeft") go(currentRef.current - 1);
      else if (e.key === "Home") go(1);
      else if (e.key === "End") go(n);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  // which page is on screen
  useEffect(() => {
    if (!pdf) return;
    const root = scroller.current;
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) ratios.current.set(Number((e.target as HTMLElement).dataset.page), e.intersectionRatio);
        let best = 1, bestR = -1;
        for (const [p, r] of ratios.current) if (r > bestR) { best = p; bestR = r; }
        if (bestR > 0) setCurrent(best);
      },
      { root, threshold: [0, 0.25, 0.5, 0.75, 1] }
    );
    pageEls.current.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [pdf, width, zoom]);

  const goTo = useCallback((p: number, smooth = true) => {
    const el = pageEls.current.get(p);
    if (el) el.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
  }, []);
  const goToRef = useRef(goTo);
  goToRef.current = goTo;
  currentRef.current = current;
  const numPagesRef = useRef(0);
  numPagesRef.current = pdf?.numPages ?? 0;
  const searchOpenRef = useRef(false);
  searchOpenRef.current = searchOpen;
  const jumpOpenRef = useRef(false);
  jumpOpenRef.current = jumpOpen;

  /** Find a word in the whole document (page after page; the text of each page is kept for the next search). */
  const runSearch = useCallback(
    async (q: string) => {
      if (!pdf) return;
      const needle = fold(q.trim().replace(/\s+/g, " "));
      const run = ++searchRun.current;
      if (needle.length < 2) {
        setHits(null);
        setSearching(null);
        return;
      }
      const found: Hit[] = [];
      setHits([]);
      setHitAt(0);
      for (let p = 1; p <= pdf.numPages; p++) {
        if (searchRun.current !== run) return;
        if (p % 3 === 1) setSearching({ page: p, of: pdf.numPages });
        let t = textCache.current.get(p);
        if (!t) {
          try {
            const page = await pdf.getPage(p);
            const vp = page.getViewport({ scale: 1 });
            const content = page.getTextContent ? await page.getTextContent() : { items: [] };
            let text = "";
            const spans: { start: number; end: number; rect: Hit["rects"][number] }[] = [];
            for (const it of content.items) {
              const str = it.str ?? "";
              if (!str) continue;
              const tr = it.transform ?? [1, 0, 0, 1, 0, 0];
              const pt = vp.convertToViewportPoint ? vp.convertToViewportPoint(tr[4], tr[5]) : [tr[4], vp.height - tr[5]];
              const fh = Math.hypot(tr[2], tr[3]) || it.height || 10;
              spans.push({
                start: text.length,
                end: text.length + str.length,
                rect: { x: pt[0] / vp.width, y: (pt[1] - fh * 0.88) / vp.height, w: (it.width ?? 0) / vp.width, h: (fh * 1.12) / vp.height },
              });
              text += str + " ";
            }
            t = { text: fold(text), spans };
            textCache.current.set(p, t);
          } catch {
            continue;
          }
        }
        let i = t.text.indexOf(needle);
        while (i !== -1) {
          const end = i + needle.length;
          const rects = t.spans.filter((sp) => sp.start < end && sp.end > i).map((sp) => sp.rect);
          found.push({ page: p, rects });
          i = t.text.indexOf(needle, end);
        }
        if (found.length && (p % 5 === 0 || p === pdf.numPages)) setHits([...found]);
      }
      if (searchRun.current !== run) return;
      setHits(found);
      setSearching(null);
      if (found.length) goTo(found[0].page);
    },
    [pdf, goTo]
  );
  const showHit = (i: number) => {
    if (!hits || !hits.length) return;
    const k = (i + hits.length) % hits.length;
    setHitAt(k);
    goTo(hits[k].page);
  };

  // reopen where I stopped
  useEffect(() => {
    if (!pdf || !resumeAt) return;
    const t = setTimeout(() => goTo(Math.min(resumeAt, pdf.numPages), false), 150);
    return () => clearTimeout(t);
  }, [pdf, resumeAt, goTo]);

  // remember the page (a little after the student stops scrolling)
  const saveState = useCallback(
    (s: { lastPage?: number; bookmarks?: number[] }) => {
      if (offline) {
        offline.onState?.({ lastPage: s.lastPage ?? current, bookmarks: s.bookmarks ?? bookmarks });
        return;
      }
      void fetch("/api/reader-state", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ doc: docKey, ...s }),
        keepalive: true,
      }).catch(() => {});
    },
    [offline, docKey, current, bookmarks]
  );
  useEffect(() => {
    if (!pdf || !stateLoaded.current) return;
    const t = setTimeout(() => saveState({ lastPage: current }), 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, pdf]);

  const toggleBookmark = (p: number) => {
    const next = bookmarks.includes(p) ? bookmarks.filter((b) => b !== p) : [...bookmarks, p].sort((a, b) => a - b);
    setBookmarks(next);
    saveState({ bookmarks: next });
  };

  /*
   * Marks show on the page at once: each one gets a local id straight away and is saved in
   * the background (the server / phone id is looked up when it is needed). If saving fails,
   * the mark is taken off again.
   */
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const realIds = useRef(new Map<string, string>());
  const saving = useRef(new Map<string, Promise<string | null>>());
  const idOf = useCallback(async (id: string): Promise<string | null> => {
    if (!id.startsWith(UI_ID)) return id;
    return realIds.current.get(id) ?? (await saving.current.get(id)) ?? null;
  }, []);
  // what can be undone (newest last)
  type Step = { do: "add"; item: Annotation } | { do: "remove"; item: Annotation } | { do: "text"; id: string; before: string | null };
  const [history, setHistoryState] = useState<Step[]>([]);
  const historyRef = useRef<Step[]>([]);
  const setHistory = useCallback((next: Step[]) => {
    historyRef.current = next;
    setHistoryState(next);
  }, []);
  const remember = (st: Step) => setHistory([...historyRef.current.slice(-49), st]);

  const save = useCallback(
    (item: Annotation) => {
      const { id: localId, ...fields } = item;
      const p = store
        .add({ ...fields, text: item.text ?? null })
        .then((saved) => {
          if (!saved) throw new Error("not saved");
          realIds.current.set(localId, saved.id);
          return saved.id;
        })
        .catch(() => {
          setItems((list) => list.filter((a) => a.id !== localId));
          setHistory(historyRef.current.filter((st) => !("item" in st) || st.item.id !== localId));
          return null;
        })
        .finally(() => saving.current.delete(localId));
      saving.current.set(localId, p);
      return p;
    },
    [store, setHistory]
  );

  const add = useCallback(
    async (a: Omit<NewAnnotation, "color">): Promise<Annotation | null> => {
      if (!canEdit) return null;
      const item = num({ ...a, color, text: a.text ?? null, id: newUiId() } as Annotation);
      setItems((list) => [...list, item]);
      remember({ do: "add", item });
      void save(item);
      return item;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [color, canEdit, save]
  );

  const dropItem = useCallback(
    (id: string) => {
      setItems((list) => list.filter((a) => a.id !== id));
      void idOf(id).then((real) => {
        if (real) {
          realIds.current.delete(id);
          return store.remove(real);
        }
      });
    },
    [store, idOf]
  );

  const remove = useCallback(
    async (id: string) => {
      if (!canEdit) return;
      const item = itemsRef.current.find((a) => a.id === id);
      if (item) remember({ do: "remove", item });
      dropItem(id);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [canEdit, dropItem]
  );

  const writeText = useCallback(
    (id: string, text: string | null) => {
      setItems((list) => list.map((a) => (a.id === id ? { ...a, text } : a)));
      void idOf(id).then((real) => (real ? store.setText(real, text) : false));
    },
    [store, idOf]
  );

  const setText = useCallback(
    async (id: string, text: string | null) => {
      if (!canEdit) return;
      const before = itemsRef.current.find((a) => a.id === id)?.text ?? null;
      if (before !== text) remember({ do: "text", id, before });
      writeText(id, text);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [canEdit, writeText]
  );

  /** Take back the last change (a mark added, a mark erased, a note edited). */
  const undo = useCallback(() => {
    if (!canEdit) return;
    const h = historyRef.current;
    const st = h[h.length - 1];
    if (!st) return;
    let rest = h.slice(0, -1);
    if (st.do === "add") dropItem(st.item.id);
    else if (st.do === "remove") {
      // put it back exactly as it was (it is saved again)
      const back = { ...st.item, id: newUiId() };
      setItems((list) => [...list, back]);
      void save(back);
      // older steps that pointed at the erased mark now point at the restored one
      rest = rest.map((x) => (x.do === "text" && x.id === st.item.id ? { ...x, id: back.id } : "item" in x && x.item.id === st.item.id ? { ...x, item: back } : x));
    } else writeText(st.id, st.before);
    setHistory(rest);
  }, [canEdit, dropItem, save, writeText, setHistory]);
  const undoRef = useRef(undo);
  undoRef.current = undo;

  const pages = pdf ? Array.from({ length: pdf.numPages }, (_, i) => i + 1) : [];
  const total = pdf?.numPages ?? 0;
  const hint: Record<Tool, string | null> = {
    none: null,
    highlight: "Drag over the part of the page you want to highlight. Tap a highlight to add a note to it.",
    marker: "Paint over the text with your finger, like a real highlighter pen.",
    underline: "Drag along the line you want to underline.",
    pen: "Draw on the page with your finger or mouse.",
    note: "Tap where you want to put a note.",
    eraser: "Tap a highlight, line, drawing or note to erase it.",
  };
  const bookmarked = bookmarks.includes(current);

  return (
    <div className="pdf-reader-root fixed inset-0 z-[90] flex flex-col bg-neutral-200 dark:bg-neutral-900" data-testid="pdf-reader" onContextMenu={(e) => e.preventDefault()}>
      <style>{`@media print { .pdf-reader-root { display: none !important; } }`}</style>

      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-black/10 bg-card px-2 py-1.5 dark:border-white/10 sm:px-3">
        <ToolBtn on={panel !== null} onClick={() => setPanel(panel ? null : "pages")} label={tUi("Pages & notes")} testId="panel-toggle">
          <PanelLeft className="size-4" aria-hidden />
        </ToolBtn>
        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground"><T>{name}</T></p>
        {canEdit && (
          <div className="flex flex-wrap items-center gap-0.5" role="group" aria-label={tUi("Tools")}>
            <ToolBtn on={tool === "none"} onClick={() => setTool("none")} label={tUi("Read")} testId="tool-read"><MousePointer2 className="size-4" aria-hidden /></ToolBtn>
            <ToolBtn on={tool === "highlight"} onClick={() => setTool("highlight")} label={tUi("Highlight")} testId="tool-highlight"><Highlighter className="size-4" aria-hidden /></ToolBtn>
            <ToolBtn on={tool === "marker"} onClick={() => setTool("marker")} label={tUi("Free highlighter")} testId="tool-marker"><Paintbrush className="size-4" aria-hidden /></ToolBtn>
            <ToolBtn on={tool === "underline"} onClick={() => setTool("underline")} label={tUi("Underline")} testId="tool-underline"><Underline className="size-4" aria-hidden /></ToolBtn>
            <ToolBtn on={tool === "pen"} onClick={() => setTool("pen")} label={tUi("Pen")} testId="tool-pen"><PenLine className="size-4" aria-hidden /></ToolBtn>
            <ToolBtn on={tool === "note"} onClick={() => setTool("note")} label={tUi("Note")} testId="tool-note"><StickyNote className="size-4" aria-hidden /></ToolBtn>
            <ToolBtn on={tool === "eraser"} onClick={() => setTool("eraser")} label={tUi("Eraser")} testId="tool-eraser"><Eraser className="size-4" aria-hidden /></ToolBtn>
            <ToolBtn on={false} onClick={undo} disabled={history.length === 0} label={tUi("Undo")} testId="tool-undo"><Undo2 className="size-4" aria-hidden /></ToolBtn>
            <span className="mx-1 hidden h-5 w-px bg-black/10 dark:bg-white/15 sm:block" />
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`${c} colour`}
                aria-pressed={color === c}
                onClick={() => setColor(c)}
                data-testid={`color-${c}`}
                className={cn("size-5 rounded-full border-2 sm:size-6", color === c ? "border-foreground" : "border-transparent")}
                style={{ background: DOT[c] }}
              />
            ))}
          </div>
        )}
        <div className="flex items-center gap-0.5">
          <ToolBtn on={bookmarked} onClick={() => toggleBookmark(current)} label={bookmarked ? tUi("Remove bookmark") : tUi("Bookmark this page")} testId="bookmark-toggle">
            {bookmarked ? <BookmarkCheck className="size-4" aria-hidden /> : <Bookmark className="size-4" aria-hidden />}
          </ToolBtn>
          <ToolBtn on={searchOpen} onClick={() => setSearchOpen((v) => !v)} label={tUi("Search in the document")} testId="search-toggle"><Search className="size-4" aria-hidden /></ToolBtn>
          <ToolBtn on={mode !== "light"} onClick={nextMode} label={mode === "light" ? tUi("Sepia pages") : mode === "sepia" ? tUi("Night mode") : tUi("Normal pages")} testId="mode-toggle"><Moon className="size-4" aria-hidden /></ToolBtn>
          <ToolBtn on={false} onClick={() => setZoom((z) => Math.max(0.6, Math.round((z - 0.2) * 10) / 10))} label={tUi("Zoom out")}><ZoomOut className="size-4" aria-hidden /></ToolBtn>
          <button type="button" onClick={() => zoomTo(1)} title={tUi("Fit to width")} className="w-11 rounded-md text-center text-xs tabular-nums text-foreground hover:bg-black/5 dark:hover:bg-white/10" data-testid="zoom-fit">{Math.round(zoom * 100)}%</button>
          <ToolBtn on={false} onClick={() => setZoom((z) => Math.min(3, Math.round((z + 0.2) * 10) / 10))} label={tUi("Zoom in")}><ZoomIn className="size-4" aria-hidden /></ToolBtn>
          <ToolBtn on={false} onClick={onClose} label={tUi("Close")} testId="reader-close"><X className="size-4" aria-hidden /></ToolBtn>
        </div>
      </div>
      {searchOpen && (
        <form
          className="flex flex-wrap items-center gap-2 border-b border-black/10 bg-card px-3 py-1.5 dark:border-white/10"
          data-testid="search-bar"
          onSubmit={(e) => {
            e.preventDefault();
            if (hits && hits.length && !searching && fold(query.trim()) === lastQuery.current) showHit(hitAt + 1);
            else {
              lastQuery.current = fold(query.trim());
              void runSearch(query);
            }
          }}
        >
          <Search className="size-4 text-qcm-muted" aria-hidden />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tUi("Search a word in this document…")}
            className="h-8 min-w-0 flex-1 rounded-md border border-qcm-line bg-card px-2 text-sm dark:border-white/15"
            data-testid="search-input"
          />
          <span className="text-xs tabular-nums text-qcm-muted" data-testid="search-count">
            {searching ? (
              <>
                <T>Searching page</T> {searching.page}/{searching.of}…{hits && hits.length ? ` (${hits.length})` : ""}
              </>
            ) : hits ? (
              hits.length ? `${hitAt + 1} / ${hits.length}` : <T>No results</T>
            ) : null}
          </span>
          <button type="button" disabled={!hits || hits.length < 2} onClick={() => showHit(hitAt - 1)} aria-label={tUi("Previous result")} className="rounded-md p-1 disabled:opacity-30" data-testid="search-prev"><ChevronUp className="size-4" /></button>
          <button type="button" disabled={!hits || hits.length < 2} onClick={() => showHit(hitAt + 1)} aria-label={tUi("Next result")} className="rounded-md p-1 disabled:opacity-30" data-testid="search-next"><ChevronDown className="size-4" /></button>
          <button type="button" onClick={() => { setSearchOpen(false); setHits(null); searchRun.current++; setSearching(null); }} aria-label={tUi("Close")} className="rounded-md p-1"><X className="size-4" /></button>
        </form>
      )}
      {offline && (
        <p className="flex items-center justify-center gap-2 bg-amber-100 px-3 py-1 text-center text-xs font-medium text-amber-900 dark:bg-amber-500/20 dark:text-amber-100" data-testid="offline-banner">
          <WifiOff className="size-3.5" aria-hidden /> {canEdit ? <T>Offline copy: new highlights and notes are kept on this phone and sent when you are back online.</T> : <T>Offline copy: your notes are shown. New notes can be added when you are online.</T>}
        </p>
      )}
      {canEdit && hint[tool] && <p className="bg-qcm-blue px-3 py-1 text-center text-xs font-medium text-white"><T>{hint[tool]!}</T></p>}

      <div className="relative flex min-h-0 flex-1">
        {panel && pdf && (
          <SidePanel
            pdf={pdf}
            panel={panel}
            setPanel={setPanel}
            current={current}
            items={items}
            bookmarks={bookmarks}
            onGo={(p) => {
              goTo(p);
              if (window.innerWidth < 768) setPanel(null);
            }}
            onRemoveBookmark={toggleBookmark}
          />
        )}
        <div ref={scroller} className="min-w-0 flex-1 touch-pan-x touch-pan-y overflow-auto overscroll-contain px-3 py-4" data-testid="reader-pages">
          {error ? (
            <p className="mx-auto max-w-md rounded-xl bg-card p-6 text-center text-sm text-red-700 dark:text-red-300" role="alert"><T>{error}</T></p>
          ) : !pdf ? (
            <p className="flex items-center justify-center gap-2 py-20 text-sm text-qcm-muted dark:text-muted-foreground">
              <Loader2 className="size-5 animate-spin" aria-hidden /> <T>Opening…</T>
              {loadPct !== null && <span className="tabular-nums" data-testid="open-pct">{loadPct}%</span>}
            </p>
          ) : (
            <div ref={pagesBox} className="mx-auto flex w-max min-w-full flex-col items-center gap-4 will-change-transform" data-testid="pages-box">
              {pages.map((n) => (
                <PageView
                  key={n}
                  doc={pdf}
                  n={n}
                  total={total}
                  width={width * zoom}
                  tool={canEdit ? tool : "none"}
                  color={color}
                  watermark={watermark}
                  mode={mode}
                  marks={hits ? hits.flatMap((h, k) => (h.page === n ? h.rects.map((r) => ({ ...r, active: k === hitAt })) : [])) : []}
                  bookmarked={bookmarks.includes(n)}
                  items={items.filter((a) => a.page === n)}
                  onAdd={add}
                  onRemove={remove}
                  onText={setText}
                  canEdit={canEdit}
                  register={(el) => {
                    if (el) pageEls.current.set(n, el);
                    else pageEls.current.delete(n);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {pdf && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2">
          {jumpOpen ? (
            <form
              className="flex items-center gap-1 rounded-full bg-black/80 px-2 py-1 text-xs font-semibold text-white"
              onSubmit={(e) => {
                e.preventDefault();
                const p = Math.round(Number(jumpTo));
                if (p >= 1 && p <= total) goTo(p, false);
                setJumpOpen(false);
              }}
            >
              <T>Go to page</T>
              <input
                autoFocus
                type="number"
                min={1}
                max={total}
                value={jumpTo}
                onChange={(e) => setJumpTo(e.target.value)}
                onBlur={() => setJumpOpen(false)}
                className="h-6 w-14 rounded bg-white px-1 text-center text-xs text-black"
                data-testid="jump-input"
              />
              / {total}
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setJumpTo(String(current));
                setJumpOpen(true);
              }}
              title={tUi("Go to page")}
              className="rounded-full bg-black/70 px-3 py-1 text-xs font-semibold text-white hover:bg-black/85"
              data-testid="page-indicator"
            >
              {current} / {total}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function ToolBtn({ on, onClick, label, children, testId, disabled }: { on: boolean; onClick: () => void; label: string; children: React.ReactNode; testId?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-pressed={on}
      data-testid={testId}
      className={cn("inline-flex size-8 items-center justify-center rounded-lg disabled:opacity-35 sm:size-9", on ? "bg-qcm-blue text-white" : "text-foreground hover:bg-black/5 dark:hover:bg-white/10")}
    >
      {children}
    </button>
  );
}

/* -------------------------------- side panel --------------------------------- */

const KIND_LABEL: Record<AnnKind, string> = { highlight: "Highlight", note: "Note", underline: "Underline", pen: "Drawing", marker: "Highlight" };

function SidePanel({
  pdf,
  panel,
  setPanel,
  current,
  items,
  bookmarks,
  onGo,
  onRemoveBookmark,
}: {
  pdf: PdfDoc;
  panel: Panel;
  setPanel: (p: Panel) => void;
  current: number;
  items: Annotation[];
  bookmarks: number[];
  onGo: (p: number) => void;
  onRemoveBookmark: (p: number) => void;
}) {
  const tab = (p: Panel, label: string, count?: number) => (
    <button
      type="button"
      onClick={() => setPanel(p)}
      aria-pressed={panel === p}
      data-testid={`panel-${p}`}
      className={cn("flex-1 rounded-md px-2 py-1.5 text-xs font-semibold", panel === p ? "bg-card text-qcm-blue shadow-sm" : "text-qcm-muted")}
    >
      <T>{label}</T>
      {count !== undefined ? ` (${count})` : ""}
    </button>
  );
  // pen drawings are not notes: the list shows highlights, underlines and notes only
  const sorted = useMemo(() => items.filter((a) => a.kind !== "pen").sort((a, b) => a.page - b.page || a.y - b.y), [items]);
  return (
    <aside className="absolute inset-y-0 left-0 z-20 flex w-[85vw] max-w-[300px] flex-col border-r border-black/10 bg-neutral-50 shadow-xl dark:border-white/10 dark:bg-neutral-950 md:static md:mt-0 md:w-[260px] md:shadow-none" data-testid="side-panel">
      <div className="flex gap-1 bg-black/5 p-1 dark:bg-white/5">
        {tab("pages", "Pages")}
        {tab("notes", "My notes", sorted.length)}
        {tab("bookmarks", "Bookmarks", bookmarks.length)}
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-2">
        {panel === "pages" && (
          <div className="grid grid-cols-2 gap-2">
            {Array.from({ length: pdf.numPages }, (_, i) => i + 1).map((p) => (
              <Thumb key={p} pdf={pdf} n={p} active={p === current} bookmarked={bookmarks.includes(p)} onClick={() => onGo(p)} />
            ))}
          </div>
        )}
        {panel === "notes" &&
          (sorted.length === 0 ? (
            <p className="p-3 text-center text-xs text-qcm-muted"><T>No highlights or notes yet. Use the tools at the top.</T></p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {sorted.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => onGo(a.page)} className="flex w-full items-start gap-2 rounded-lg bg-card p-2 text-left text-xs hover:ring-1 hover:ring-qcm-blue" data-testid="panel-note">
                    <span className="mt-0.5 size-3 shrink-0 rounded-full" style={{ background: DOT[a.color] }} />
                    <span className="min-w-0 flex-1">
                      <span className="font-semibold text-foreground"><T>{KIND_LABEL[a.kind]}</T> · p. {a.page}</span>
                      {a.text && <span className="mt-0.5 block line-clamp-3 whitespace-pre-line text-qcm-muted">{a.text}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ))}
        {panel === "bookmarks" &&
          (bookmarks.length === 0 ? (
            <p className="p-3 text-center text-xs text-qcm-muted"><T>No bookmarks yet. Tap the bookmark button to mark the page you are on.</T></p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {bookmarks.map((p) => (
                <li key={p} className="flex items-center gap-2 rounded-lg bg-card p-2 text-xs" data-testid="panel-bookmark">
                  <BookmarkCheck className="size-4 text-qcm-blue" aria-hidden />
                  <button type="button" onClick={() => onGo(p)} className="flex-1 text-left font-semibold text-foreground">
                    <T>Page</T> {p}
                  </button>
                  <button type="button" onClick={() => onRemoveBookmark(p)} aria-label="Remove" className="rounded p-1 text-qcm-muted hover:text-red-600">
                    <X className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          ))}
      </div>
    </aside>
  );
}

function Thumb({ pdf, n, active, bookmarked, onClick }: { pdf: PdfDoc; n: number; active: boolean; bookmarked: boolean; onClick: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setVisible(true), { rootMargin: "300px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!visible) return;
    let task: { cancel: () => void } | null = null;
    (async () => {
      const page = await pdf.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: 220 / base.width });
      const c = canvas.current;
      if (!c) return;
      c.width = Math.floor(vp.width);
      c.height = Math.floor(vp.height);
      const ctx = c.getContext("2d");
      if (!ctx) return;
      const t = page.render({ canvasContext: ctx, viewport: vp });
      task = t;
      await t.promise.catch(() => {});
    })();
    return () => task?.cancel();
  }, [pdf, n, visible]);
  return (
    <button ref={ref} type="button" onClick={onClick} data-testid="thumb" className={cn("relative flex flex-col items-center gap-1 rounded-md p-1", active ? "bg-qcm-blue/15 ring-2 ring-qcm-blue" : "hover:bg-black/5 dark:hover:bg-white/5")}>
      <canvas ref={canvas} className="w-full bg-white shadow-sm" style={{ aspectRatio: "0.707" }} />
      <span className="text-[11px] font-semibold text-foreground">{n}</span>
      {bookmarked && <BookmarkCheck className="absolute right-1.5 top-1.5 size-4 text-qcm-blue" aria-hidden />}
    </button>
  );
}

/* ----------------------------------- page ------------------------------------ */

const FREEHAND: AnnKind[] = ["pen", "marker"];

function PageView({
  doc,
  n,
  total,
  width,
  tool,
  color,
  watermark,
  mode = "light",
  marks = [],
  bookmarked,
  items,
  onAdd,
  onRemove,
  onText,
  canEdit,
  register,
}: {
  doc: PdfDoc;
  n: number;
  total: number;
  width: number;
  tool: Tool;
  color: Color;
  watermark: string | null;
  mode?: ReadMode;
  /** Search results on this page (the active one is brighter). */
  marks?: { x: number; y: number; w: number; h: number; active: boolean }[];
  bookmarked: boolean;
  items: Annotation[];
  onAdd: (a: Omit<NewAnnotation, "color">) => Promise<Annotation | null>;
  onRemove: (id: string) => Promise<void>;
  onText: (id: string, text: string | null) => Promise<void>;
  canEdit: boolean;
  register: (el: HTMLDivElement | null) => void;
}) {
  const tUi = useT();
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ratio, setRatio] = useState(1.414);
  const [visible, setVisible] = useState(n <= 2);
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [stroke, setStroke] = useState<number[][] | null>(null);
  const downOn = useRef<{ ann: string | null; x: number; y: number } | null>(null);
  const [noteAt, setNoteAt] = useState<{ x: number; y: number } | null>(null);
  const [noteText, setNoteText] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    register(wrap.current);
    return () => register(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // drawn only when the page is near the screen (pages far away keep their last picture)
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => setVisible(es.some((e) => e.isIntersecting)), { rootMargin: "800px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  /*
   * Smooth zoom: while the sharp picture for the new size is drawn off screen, the old
   * picture stays (stretched by the browser); then it is swapped in one go — no white flash.
   * Several quick zoom steps draw only once.
   */
  const drawnWidth = useRef(0);
  useEffect(() => {
    if (!visible || drawnWidth.current === width) return;
    let task: { cancel: () => void; promise: Promise<void> } | null = null;
    let cancelled = false;
    const timer = setTimeout(
      async () => {
        try {
          const page = await doc.getPage(n);
          if (cancelled) return;
          const base = page.getViewport({ scale: 1 });
          setRatio(base.height / base.width);
          // sharp on good screens, but never a picture so big that phones drop it
          let scale = (width / base.width) * Math.min(2, window.devicePixelRatio || 1);
          const maxPixels = 12_000_000;
          if (base.width * base.height * scale * scale > maxPixels) scale = Math.sqrt(maxPixels / (base.width * base.height));
          const vp = page.getViewport({ scale });
          const off = document.createElement("canvas");
          off.width = Math.floor(vp.width);
          off.height = Math.floor(vp.height);
          const octx = off.getContext("2d");
          if (!octx) return;
          task = page.render({ canvasContext: octx, viewport: vp });
          await task.promise;
          const c = canvas.current;
          if (cancelled || !c) return;
          c.width = off.width;
          c.height = off.height;
          c.getContext("2d")?.drawImage(off, 0, 0);
          drawnWidth.current = width;
          off.width = off.height = 0; // free the memory now
        } catch {
          /* cancelled (another zoom step) or page not available: try again next time */
        }
      },
      drawnWidth.current ? 160 : 0
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
      task?.cancel();
    };
  }, [doc, n, width, visible]);

  const at = (e: { clientX: number; clientY: number }) => {
    const r = wrap.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };

  const height = width * ratio;
  const dragging = tool === "highlight" || tool === "underline";
  const freehand = tool === "pen" || tool === "marker";
  const erase = tool === "eraser";
  const markerWidth = Math.max(10, width * 0.022);

  /** Tapping something already on the page: erase it, or open its note. */
  const tapOn = (id: string) => {
    if (erase) {
      void onRemove(id);
      return;
    }
    setNoteAt(null);
    setEditing(null);
    setOpenId(openId === id ? null : id);
  };
  const annOf = (el: EventTarget | null) => ((el as HTMLElement | null)?.closest?.("[data-ann]") as HTMLElement | null)?.dataset.ann ?? null;

  const openNoteEditor = (a: Annotation) => {
    setOpenId(a.id);
    setEditing(a.id);
    setDraft(a.text ?? "");
  };

  return (
    <div
      ref={wrap}
      data-testid="reader-page"
      data-page={n}
      data-mode={mode}
      className={cn(
        "relative select-none shadow-md",
        mode === "night" ? "bg-neutral-800" : mode === "sepia" ? "bg-[#f4ecd8]" : "bg-white",
        (dragging || freehand) && "cursor-crosshair touch-none",
        tool === "note" && "cursor-copy",
        erase && "cursor-pointer"
      )}
      style={{ width, height }}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("[data-note-form]")) return;
        const ann = annOf(e.target);
        downOn.current = { ann, x: e.clientX, y: e.clientY };
        if (!dragging && !freehand) return;
        if (openId) setOpenId(null);
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        const p = at(e);
        if (freehand) setStroke([[p.x, p.y]]);
        else setDrag({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
      }}
      onPointerMove={(e) => {
        if (freehand && stroke) {
          // all the small moves the screen saw since the last frame: a smoother line
          const evs = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() ?? [];
          const list = evs.length ? evs : [e.nativeEvent];
          const next = [...stroke];
          for (const ev of list) {
            const p = at(ev);
            const last = next[next.length - 1];
            if (Math.abs(p.x - last[0]) + Math.abs(p.y - last[1]) > 0.0015) next.push([p.x, p.y]);
          }
          if (next.length !== stroke.length) setStroke(next);
          return;
        }
        if (!dragging || !drag) return;
        const p = at(e);
        setDrag({ ...drag, x1: p.x, y1: p.y });
      }}
      onPointerUp={async (e) => {
        const down = downOn.current;
        downOn.current = null;
        const tapped = !!down && Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y) < 8;
        if (freehand && stroke) {
          const pts = stroke;
          setStroke(null);
          // a tap (no drawing) on a highlight opens its note
          if (tapped && down?.ann) return tapOn(down.ann);
          if (pts.length >= 2) {
            const points = pts.map((p) => [Math.round(p[0] * 10000) / 10000, Math.round(p[1] * 10000) / 10000]);
            const item = await onAdd({ page: n, kind: tool as AnnKind, ...strokeBox(points), points });
            if (item && tool === "marker") setOpenId(item.id);
          }
          return;
        }
        if (dragging && drag) {
          const x = Math.min(drag.x0, drag.x1), w = Math.abs(drag.x1 - drag.x0);
          setDrag(null);
          if (tapped && down?.ann) return tapOn(down.ann);
          let item: Annotation | null = null;
          if (tool === "underline") {
            const y = Math.max(drag.y0, drag.y1);
            if (w > 0.01) item = await onAdd({ page: n, kind: "underline", x, y: Math.max(0, y - 0.004), w, h: 0.006 });
          } else {
            const y = Math.min(drag.y0, drag.y1), h = Math.abs(drag.y1 - drag.y0);
            if (w > 0.01 && h > 0.005) item = await onAdd({ page: n, kind: "highlight", x, y, w, h });
          }
          // right after highlighting: offer to add a note to it
          if (item) setOpenId(item.id);
          return;
        }
        if (tapped && down?.ann) return tapOn(down.ann);
      }}
      onPointerCancel={() => {
        setStroke(null);
        setDrag(null);
        downOn.current = null;
      }}
      onClick={(e) => {
        if (tool !== "note") return;
        if ((e.target as HTMLElement).closest("[data-note-form]") || annOf(e.target)) return;
        setOpenId(null);
        setNoteAt(at(e));
        setNoteText("");
      }}
    >
      <canvas ref={canvas} className="pointer-events-none absolute inset-0 size-full" style={{ filter: MODE_FILTER[mode] }} aria-label={`Page ${n} of ${total}`} />

      {/* search results */}
      {marks.length > 0 && (
        <div aria-hidden className="pointer-events-none absolute inset-0">
          {marks.map((m, i) => (
            <span
              key={i}
              data-testid={m.active ? "search-hit-active" : "search-hit"}
              className={cn("absolute rounded-[2px]", m.active ? "bg-orange-500/45 ring-2 ring-orange-500" : "bg-yellow-300/45")}
              style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%`, width: `${m.w * 100}%`, height: `${m.h * 100}%` }}
            />
          ))}
        </div>
      )}

      {/* the student's email over the page too (it is also printed inside the file) */}
      {watermark && (
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          {[0.18, 0.5, 0.82].map((top) => (
            <span
              key={top}
              className="absolute left-1/2 whitespace-nowrap font-mono font-bold text-slate-500/15"
              style={{ top: `${top * 100}%`, transform: "translate(-50%, -50%) rotate(-30deg)", fontSize: Math.max(12, width / 28) }}
            >
              {watermark}
            </span>
          ))}
        </div>
      )}

      {/* free-hand: smooth highlighter (marker) and pen */}
      <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
        {items
          .filter((a) => FREEHAND.includes(a.kind) && a.points && a.points.length > 1)
          .sort((a, b) => (a.kind === "marker" ? -1 : 0) - (b.kind === "marker" ? -1 : 0))
          .map((a) => {
            const d = smoothPath(a.points!);
            const marker = a.kind === "marker";
            return (
              <g key={a.id} data-ann={a.id} data-testid={marker ? "marker-stroke" : "pen-stroke"} style={{ mixBlendMode: marker ? "multiply" : undefined }}>
                {/* a wide invisible line makes thin strokes easy to tap */}
                <path d={d} fill="none" stroke="transparent" strokeWidth={Math.max(18, marker ? markerWidth : 0)} strokeLinecap="round" vectorEffect="non-scaling-stroke" style={{ pointerEvents: "stroke", cursor: "pointer" }} />
                <path
                  d={d}
                  fill="none"
                  stroke={marker ? HL_SOLID[a.color] : DOT[a.color]}
                  strokeOpacity={marker ? 0.42 : 1}
                  strokeWidth={marker ? markerWidth : 2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            );
          })}
        {stroke && stroke.length > 1 && (
          <path
            d={smoothPath(stroke)}
            fill="none"
            stroke={tool === "marker" ? HL_SOLID[color] : DOT[color]}
            strokeOpacity={tool === "marker" ? 0.42 : 1}
            strokeWidth={tool === "marker" ? markerWidth : 2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            style={{ mixBlendMode: tool === "marker" ? "multiply" : undefined }}
          />
        )}
      </svg>

      {items.map((a) =>
        a.kind === "highlight" ? (
          <button
            key={a.id}
            type="button"
            data-ann={a.id}
            data-testid="hl"
            aria-label={erase ? tUi("Erase") : a.text ? tUi("Highlight with a note") : tUi("Highlight")}
            onClick={(e) => e.stopPropagation()}
            className="absolute rounded-sm"
            style={{ left: `${a.x * 100}%`, top: `${a.y * 100}%`, width: `${a.w * 100}%`, height: `${a.h * 100}%`, background: HL[a.color], mixBlendMode: "multiply" }}
          />
        ) : a.kind === "underline" ? (
          <button
            key={a.id}
            type="button"
            data-ann={a.id}
            data-testid="underline"
            aria-label={erase ? tUi("Erase") : tUi("Underline")}
            onClick={(e) => e.stopPropagation()}
            className="absolute"
            style={{ left: `${a.x * 100}%`, top: `${a.y * 100}%`, width: `${a.w * 100}%`, height: 14, transform: "translateY(-6px)" }}
          >
            <span className="absolute inset-x-0 bottom-1 block rounded-full" style={{ height: 2.5, background: DOT[a.color] }} />
          </button>
        ) : a.kind === "note" ? (
          <button
            key={a.id}
            type="button"
            data-ann={a.id}
            data-testid="note-pin"
            aria-label={erase ? tUi("Erase") : tUi("Note")}
            onClick={(e) => e.stopPropagation()}
            className="absolute flex size-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full shadow ring-2 ring-white"
            style={{ left: `${a.x * 100}%`, top: `${a.y * 100}%`, background: DOT[a.color] }}
          >
            <StickyNote className="size-3.5 text-black/70" aria-hidden />
          </button>
        ) : null
      )}

      {/* a small note badge on highlights that carry a note */}
      {items
        .filter((a) => a.kind !== "note" && a.text)
        .map((a) => (
          <button
            key={`badge-${a.id}`}
            type="button"
            data-ann={a.id}
            data-testid="hl-note-badge"
            aria-label={tUi("Open the note")}
            onClick={(e) => e.stopPropagation()}
            className="absolute flex size-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow ring-1 ring-black/10"
            style={{ left: `${Math.min(0.985, a.x + a.w) * 100}%`, top: `${Math.max(0.01, a.y) * 100}%` }}
          >
            <StickyNote className="size-3 text-amber-600" aria-hidden />
          </button>
        ))}

      {openId && (() => {
        const a = items.find((x) => x.id === openId);
        if (!a) return null;
        const isEditing = editing === a.id;
        return (
          <div
            data-note-form
            data-testid="ann-popover"
            className="absolute z-10 w-64 max-w-[85%] rounded-lg border border-qcm-line bg-card p-3 text-sm shadow-lg dark:border-white/15"
            style={{ left: `min(${a.x * 100}%, calc(100% - 16rem))`, top: `min(calc(${(a.y + a.h) * 100}% + 10px), calc(100% - 9rem))` }}
            onClick={(e) => e.stopPropagation()}
          >
            <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-qcm-muted">
              <span className="size-2.5 rounded-full" style={{ background: DOT[a.color] }} /> <T>{KIND_LABEL[a.kind]}</T>
            </p>
            {isEditing ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void onText(a.id, draft.trim() || null);
                  setEditing(null);
                }}
              >
                <textarea autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} rows={3} maxLength={2000} placeholder={tUi("Write a note for this highlight…")} className="w-full rounded-md border border-qcm-line bg-card p-2 text-sm text-foreground dark:border-white/15" data-testid="ann-note-input" />
                <div className="mt-2 flex justify-end gap-2">
                  <button type="button" onClick={() => setEditing(null)} className="text-xs font-semibold text-foreground"><T>Cancel</T></button>
                  <button type="submit" className="rounded-md bg-qcm-blue px-3 py-1 text-xs font-semibold text-white" data-testid="ann-note-save"><T>Save note</T></button>
                </div>
              </form>
            ) : (
              <>
                {a.text ? (
                  <p className="whitespace-pre-line break-words text-foreground" data-testid="note-text">{a.text}</p>
                ) : a.kind !== "note" ? (
                  <p className="text-xs text-qcm-muted dark:text-muted-foreground"><T>No note on this highlight yet.</T></p>
                ) : null}
                <div className="mt-2 flex flex-wrap items-center justify-end gap-3">
                  <button type="button" onClick={() => setOpenId(null)} className="text-xs font-semibold text-foreground"><T>Close</T></button>
                  {canEdit && a.kind !== "pen" && (
                    <button type="button" onClick={() => openNoteEditor(a)} className="inline-flex items-center gap-1 text-xs font-semibold text-qcm-blue" data-testid="ann-note-edit">
                      <Pencil className="size-3.5" aria-hidden /> {a.text ? <T>Edit note</T> : <T>Add a note</T>}
                    </button>
                  )}
                  {canEdit && (
                    <button type="button" data-testid="ann-delete" onClick={() => { void onRemove(a.id); setOpenId(null); }} className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-300">
                      <Trash2 className="size-3.5" aria-hidden /> <T>Delete</T>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        );
      })()}

      {drag && (
        <div
          className="pointer-events-none absolute rounded-sm"
          style={
            tool === "underline"
              ? { left: `${Math.min(drag.x0, drag.x1) * 100}%`, top: `${Math.max(drag.y0, drag.y1) * 100}%`, width: `${Math.abs(drag.x1 - drag.x0) * 100}%`, height: 3, background: DOT[color] }
              : { left: `${Math.min(drag.x0, drag.x1) * 100}%`, top: `${Math.min(drag.y0, drag.y1) * 100}%`, width: `${Math.abs(drag.x1 - drag.x0) * 100}%`, height: `${Math.abs(drag.y1 - drag.y0) * 100}%`, background: HL[color], outline: "1px dashed rgba(0,0,0,.3)" }
          }
        />
      )}

      {noteAt && (
        <form
          data-note-form
          data-testid="note-form"
          className="absolute z-10 w-64 max-w-[85%] rounded-lg border border-qcm-line bg-card p-3 shadow-lg dark:border-white/15"
          style={{ left: `min(${noteAt.x * 100}%, calc(100% - 16rem))`, top: `min(calc(${noteAt.y * 100}% + 8px), calc(100% - 9rem))` }}
          onClick={(e) => e.stopPropagation()}
          onSubmit={(e) => {
            e.preventDefault();
            if (!noteText.trim()) return;
            void onAdd({ page: n, kind: "note", x: noteAt.x, y: noteAt.y, w: 0, h: 0, text: noteText.trim() });
            setNoteAt(null);
          }}
        >
          <textarea autoFocus value={noteText} onChange={(e) => setNoteText(e.target.value)} rows={3} placeholder={tUi("Your note…")} className="w-full rounded-md border border-qcm-line bg-card p-2 text-sm text-foreground dark:border-white/15" data-testid="note-input" />
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setNoteAt(null)} className="text-xs font-semibold text-foreground"><T>Cancel</T></button>
            <button type="submit" className="rounded-md bg-qcm-blue px-3 py-1 text-xs font-semibold text-white" data-testid="note-save"><T>Save note</T></button>
          </div>
        </form>
      )}

      {bookmarked && <BookmarkCheck className="pointer-events-none absolute right-2 top-0 size-6 text-qcm-blue drop-shadow" aria-hidden data-testid="page-bookmark" />}
      <span className="pointer-events-none absolute bottom-1 right-2 rounded bg-black/40 px-1.5 text-[10px] font-semibold text-white">{n} / {total}</span>
    </div>
  );
}
