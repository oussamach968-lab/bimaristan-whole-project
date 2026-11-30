"use client";

/**
 * Big-file uploads that survive slow or cut connections (Supabase "resumable uploads", TUS).
 *
 * The file is sent in 6 MB pieces. If the connection drops, only the current piece is sent
 * again, after a short wait; if the page is closed, the next try on the same file continues
 * where it stopped (for 24 hours). It uses the one-time upload token our server gives
 * (createSignedUploadUrl), so nobody needs any extra storage permission.
 *
 * When resumable upload isn't available (old storage), it falls back to the normal upload.
 */

const CHUNK = 6 * 1024 * 1024; // Supabase requires exactly 6 MB pieces (the last one can be smaller)
const WAITS = [1000, 2000, 4000, 8000, 15000, 30000, 30000, 30000];

export type UploadProgress = { sent: number; total: number; retrying: boolean };
export type UploadOptions = {
  bucket: string;
  path: string;
  token: string;
  file: File;
  contentType?: string;
  onProgress?: (p: UploadProgress) => void;
  signal?: AbortSignal;
};

/** Where to send it: Supabase's direct storage host first (recommended for big files), then the usual one. */
function endpoints(): string[] {
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
  const direct = base.replace(/^https:\/\/([a-z0-9]+)\.supabase\.co$/i, "https://$1.storage.supabase.co");
  // uploads made with a one-time upload token use the ".../sign" address
  const path = "/storage/v1/upload/resumable/sign";
  return direct === base ? [`${base}${path}`] : [`${direct}${path}`, `${base}${path}`];
}

function headers(token: string, extra: Record<string, string> = {}): Record<string, string> {
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  // the one-time token (x-signature) is the permission; the public key only gets us through the gateway
  const h: Record<string, string> = { "Tus-Resumable": "1.0.0", apikey: anon, "x-signature": token, ...extra };
  if (anon.startsWith("eyJ")) h.authorization = `Bearer ${anon}`;
  return h;
}

const b64 = (s: string) => btoa(unescape(encodeURIComponent(s)));
const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(t);
      reject(new DOMException("aborted", "AbortError"));
    });
  });

/** Where an unfinished upload of this exact file can continue (kept in this browser for 24 h). */
// the folder (book / lesson) is part of the key: a file continues only into the same book or lesson
const folderOf = (path: string) => path.split("/").slice(0, -1).join("/");
const keyFor = (bucket: string, folder: string, file: File) => `bimaristan:upload:${bucket}:${folder}:${file.name}:${file.size}:${file.lastModified}`;
const memoryKey = (o: UploadOptions) => keyFor(o.bucket, folderOf(o.path), o.file);
type Saved = { location: string; path: string; token: string; at: number };
export function savedUpload(bucket: string, folder: string, file: File): Saved | null {
  try {
    const raw = window.localStorage.getItem(keyFor(bucket, folder, file));
    if (!raw) return null;
    const s = JSON.parse(raw) as Saved;
    return Date.now() - s.at < 23 * 3600_000 ? s : null;
  } catch {
    return null;
  }
}
function remember(o: UploadOptions, location: string | null) {
  try {
    if (location) window.localStorage.setItem(memoryKey(o), JSON.stringify({ location, path: o.path, token: o.token, at: Date.now() } satisfies Saved));
    else window.localStorage.removeItem(memoryKey(o));
  } catch {
    /* storage blocked: no resume after reload, uploads still work */
  }
}

/** One request with upload progress (fetch can't report it). */
function xhr(method: string, url: string, h: Record<string, string>, body: Blob | null, onSent?: (n: number) => void, signal?: AbortSignal) {
  return new Promise<{ status: number; header: (n: string) => string | null }>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open(method, url);
    for (const [k, v] of Object.entries(h)) x.setRequestHeader(k, v);
    x.timeout = 120_000; // one 6 MB piece: 2 minutes at most, then we try it again
    if (onSent) x.upload.onprogress = (e) => onSent(e.loaded);
    x.onload = () => resolve({ status: x.status, header: (n) => x.getResponseHeader(n) });
    x.onerror = () => reject(new Error("network"));
    x.ontimeout = () => reject(new Error("timeout"));
    x.onabort = () => reject(new DOMException("aborted", "AbortError"));
    signal?.addEventListener("abort", () => x.abort());
    x.send(body);
  });
}

class Unsupported extends Error {}

async function create(o: UploadOptions, url: string): Promise<string> {
  const meta = [
    `bucketName ${b64(o.bucket)}`,
    `objectName ${b64(o.path)}`,
    `contentType ${b64(o.contentType ?? (o.file.type || "application/octet-stream"))}`,
    `cacheControl ${b64("3600")}`,
  ].join(",");
  const r = await xhr("POST", url, headers(o.token, { "Upload-Length": String(o.file.size), "Upload-Metadata": meta }), null, undefined, o.signal);
  // refused (not a connection problem): don't keep trying, use the normal upload instead
  if ([400, 401, 403, 404, 405, 501].includes(r.status)) throw new Unsupported(`no tus (${r.status})`);
  const loc = r.header("Location");
  if (r.status !== 201 || !loc) throw new Error(`create ${r.status}`);
  return new URL(loc, url).toString();
}

async function offsetOf(location: string, o: UploadOptions): Promise<number | null> {
  const r = await xhr("HEAD", location, headers(o.token), null, undefined, o.signal);
  if (r.status === 404 || r.status === 410) return null; // expired or unknown: start again
  const off = Number(r.header("Upload-Offset"));
  return r.status >= 200 && r.status < 300 && Number.isFinite(off) ? off : null;
}

/**
 * Upload the file; resolves when it is fully stored at `path`.
 * Returns the storage path actually used (an unfinished earlier upload of the same file
 * may continue under its own path).
 */
export async function resumableUpload(o: UploadOptions): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const total = o.file.size;
  const report = (sent: number, retrying = false) => o.onProgress?.({ sent: Math.min(sent, total), total, retrying });
  let location: string | null = null;
  let offset = 0;

  // continue an unfinished upload of this same file?
  const saved = savedUpload(o.bucket, folderOf(o.path), o.file);
  if (saved) {
    try {
      const off = await offsetOf(saved.location, { ...o, token: saved.token });
      if (off !== null) {
        location = saved.location;
        offset = off;
        o = { ...o, path: saved.path, token: saved.token };
      }
    } catch {
      /* start a new one */
    }
  }

  try {
    if (!location) {
      // starting the upload: try each address; if none can be reached a few times in a row,
      // use the normal upload (nothing was sent yet, so nothing is lost)
      const urls = endpoints();
      let tries = 0;
      for (;;) {
        try {
          location = await create(o, urls[tries % urls.length]);
          break;
        } catch (e) {
          if (e instanceof Unsupported || (e as Error).name === "AbortError") throw e;
          if (tries >= 3) throw new Unsupported("unreachable");
          report(0, true);
          await sleep(WAITS[tries++], o.signal);
        }
      }
      remember(o, location);
    }
    report(offset);

    let tries = 0;
    while (offset < total) {
      const piece = o.file.slice(offset, Math.min(total, offset + CHUNK));
      try {
        const r = await xhr(
          "PATCH",
          location!,
          headers(o.token, { "Upload-Offset": String(offset), "Content-Type": "application/offset+octet-stream" }),
          piece,
          (n) => report(offset + n),
          o.signal
        );
        if (r.status === 409) {
          // the server has a different position: ask it, then continue from there
          const off = await offsetOf(location!, o);
          if (off === null) throw new Error("lost");
          offset = off;
          continue;
        }
        if (r.status === 404 || r.status === 410 || r.status === 401 || r.status === 403) throw new Error("expired");
        if (r.status === 413) return { ok: false, error: "This file is bigger than the storage allows." };
        if (r.status < 200 || r.status >= 300) throw new Error(`patch ${r.status}`);
        const next = Number(r.header("Upload-Offset"));
        offset = Number.isFinite(next) && next > offset ? next : offset + piece.size;
        tries = 0;
        report(offset);
      } catch (e) {
        if ((e as Error).name === "AbortError") throw e;
        if ((e as Error).message === "expired" || (e as Error).message === "lost") {
          remember(o, null);
          return { ok: false, error: "The upload expired. Please choose the file again." };
        }
        if (tries >= WAITS.length) throw e;
        report(offset, true);
        await sleep(WAITS[tries++], o.signal);
        // where did the server stop? (part of the piece may have arrived)
        try {
          const off = await offsetOf(location!, o);
          if (off !== null) offset = off;
        } catch {
          /* still offline: the next round tries again */
        }
      }
    }
    remember(o, null);
    return { ok: true, path: o.path };
  } catch (e) {
    if (e instanceof Unsupported) {
      console.warn("[upload] resumable upload not available, using the normal upload:", (e as Error).message);
      return fallback(o);
    }
    if ((e as Error).name === "AbortError") return { ok: false, error: "Upload cancelled." };
    return { ok: false, error: "The connection kept failing. Your upload is kept: choose the same file again to continue where it stopped." };
  }
}

/** Old single-request upload (used only when resumable upload isn't available). */
async function fallback(o: UploadOptions): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const { createClient } = await import("@/lib/supabase/client");
  const { error } = await createClient().storage.from(o.bucket).uploadToSignedUrl(o.path, o.token, o.file, { contentType: o.contentType ?? o.file.type });
  return error ? { ok: false, error: "The file could not be uploaded. Check your connection and try again." } : { ok: true, path: o.path };
}
