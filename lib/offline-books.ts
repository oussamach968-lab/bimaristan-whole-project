"use client";

import { offlineAllowedHere } from "@/lib/offline-device";

import type { AnnStore, Annotation, NewAnnotation } from "@/components/dashboard/courses/pdf-reader";

/**
 * Ebook chapters saved for offline reading — on phones only, and only inside the app.
 *
 * The chapter (the student's own stamped copy) is kept in the browser's private app
 * storage (IndexedDB), encrypted with a key the server gives for this student and chapter.
 * It is never a file in the phone's Downloads. The app must reach the server again at
 * least every 3 days (or before the plan ends): the server then confirms the student still
 * has the book. When access is gone, the copy is deleted.
 */

export type SavedChapter = {
  chapterId: string;
  bookId: string;
  bookSlug: string;
  bookTitle: string;
  author: string;
  chapterTitle: string;
  watermark: string | null;
  keyB64: string;
  iv: number[];
  data: ArrayBuffer;
  size: number;
  validUntil: string;
  savedAt: string;
  checkedAt: string;
  annotations: Annotation[];
  lastPage: number;
  bookmarks: number[];
  /** Changes made offline, sent to the server when back online. */
  pending?: Pending;
};
type Pending = { creates: string[]; deletes: string[]; texts: Record<string, string | null> };
export type SavedInfo = Omit<SavedChapter, "data" | "keyB64" | "iv">;

const DB = "bimaristan-offline";
const STORE = "chapters";

/** Saving for offline is offered on phones / tablets, and in the installed app on a computer. */
export function isMobileDevice(): boolean {
  return offlineAllowedHere();
}

export function offlineSupported(): boolean {
  return typeof window !== "undefined" && "indexedDB" in window && !!window.crypto?.subtle;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: "chapterId" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    t.oncomplete = () => db.close();
  });
}

const b64ToBytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function importKey(b64: string) {
  return crypto.subtle.importKey("raw", b64ToBytes(b64), "AES-GCM", false, ["encrypt", "decrypt"]);
}

type Grant = { ok: true; key: string; validUntil: string; book: { id: string; title: string; author: string; slug: string }; chapter: { id: string; title: string }; watermark: string | null };

/** Ask the server: may I keep this chapter offline? (403 = access gone) */
async function grant(chapterId: string): Promise<Grant | "revoked" | "offline"> {
  const r = await fetch(`/api/book-chapters/${chapterId}/offline`, { method: "POST", cache: "no-store" }).catch(() => null);
  if (!r) return "offline";
  if (r.status === 403 || r.status === 404) return "revoked";
  if (!r.ok) return "offline";
  const j = (await r.json().catch(() => null)) as Grant | null;
  return j?.ok ? j : "offline";
}

/** Save one chapter on this phone. */
export async function saveChapter(chapterId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!offlineSupported()) return { ok: false, error: "This browser can't keep books offline." };
  const g = await grant(chapterId);
  if (g === "offline") return { ok: false, error: "You need an internet connection to save a book." };
  if (g === "revoked") return { ok: false, error: "Buy this book to keep it offline." };
  const res = await fetch(`/dashboard/books/chapter-file/${chapterId}`, { cache: "no-store" }).catch(() => null);
  if (!res || !res.ok) return { ok: false, error: "The chapter couldn't be downloaded. Try again." };
  const plain = new Uint8Array(await res.arrayBuffer());
  const anns = await fetch(`/api/book-chapters/${chapterId}/annotations`, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : { items: [] }))
    .catch(() => ({ items: [] }));
  const st = await fetch(`/api/reader-state?doc=book:${chapterId}`, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await importKey(g.key), plain);
  const now = new Date().toISOString();
  const row: SavedChapter = {
    chapterId,
    bookId: g.book.id,
    bookSlug: g.book.slug,
    bookTitle: g.book.title,
    author: g.book.author,
    chapterTitle: g.chapter.title,
    watermark: g.watermark,
    keyB64: g.key,
    iv: Array.from(iv),
    data,
    size: plain.length,
    validUntil: g.validUntil,
    savedAt: now,
    checkedAt: now,
    annotations: (anns as { items?: Annotation[] }).items ?? [],
    lastPage: (st as { lastPage?: number } | null)?.lastPage ?? 1,
    bookmarks: (st as { bookmarks?: number[] } | null)?.bookmarks ?? [],
  };
  try {
    await tx("readwrite", (s) => s.put(row));
  } catch {
    return { ok: false, error: "Not enough space on this device to keep this chapter." };
  }
  warmOfflinePage();
  return { ok: true };
}

export async function listSaved(): Promise<SavedInfo[]> {
  if (!offlineSupported()) return [];
  try {
    const rows = await tx<SavedChapter[]>("readonly", (s) => s.getAll() as IDBRequest<SavedChapter[]>);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    return rows.map(({ data, keyB64, iv, ...info }) => info);
  } catch {
    return [];
  }
}

export async function removeSaved(chapterId: string): Promise<void> {
  try {
    await tx("readwrite", (s) => s.delete(chapterId));
  } catch {
    /* nothing to remove */
  }
}

/** Ask the server again for every saved chapter; delete what the student lost. */
export async function recheckSaved(): Promise<{ removed: number; checked: number }> {
  let removed = 0, checked = 0;
  if (!offlineSupported() || (typeof navigator !== "undefined" && !navigator.onLine)) return { removed, checked };
  let rows: SavedChapter[] = [];
  try {
    rows = await tx<SavedChapter[]>("readonly", (s) => s.getAll() as IDBRequest<SavedChapter[]>);
  } catch {
    return { removed, checked };
  }
  for (const r of rows) {
    const g = await grant(r.chapterId);
    if (g === "offline") continue;
    if (g === "revoked") {
      await removeSaved(r.chapterId);
      removed++;
      continue;
    }
    checked++;
    await syncPending(r.chapterId);
    const fresh = await getRow(r.chapterId);
    if (fresh?.pending && (fresh.pending.creates.length || fresh.pending.deletes.length || Object.keys(fresh.pending.texts).length)) {
      // some changes could not be sent yet: keep the phone's version of the notes
      await tx("readwrite", (s) => s.put({ ...fresh, validUntil: g.validUntil, checkedAt: new Date().toISOString() }));
      continue;
    }
    const anns = await fetch(`/api/book-chapters/${r.chapterId}/annotations`, { cache: "no-store" })
      .then((x) => (x.ok ? x.json() : null))
      .catch(() => null);
    const base = fresh ?? r;
    await tx("readwrite", (s) =>
      s.put({
        ...base,
        validUntil: g.validUntil,
        checkedAt: new Date().toISOString(),
        bookTitle: g.book.title,
        chapterTitle: g.chapter.title,
        annotations: (anns as { items?: Annotation[] } | null)?.items ?? base.annotations,
      })
    );
  }
  return { removed, checked };
}

export type OpenResult = { ok: true; bytes: Uint8Array; row: SavedInfo } | { ok: false; error: string; expired?: boolean };

/** Unlock a saved chapter (only before its offline time runs out). */
export async function openSaved(chapterId: string): Promise<OpenResult> {
  let row: SavedChapter | undefined;
  try {
    row = await tx<SavedChapter | undefined>("readonly", (s) => s.get(chapterId) as IDBRequest<SavedChapter | undefined>);
  } catch {
    row = undefined;
  }
  if (!row) return { ok: false, error: "This chapter isn't saved on this device." };
  if (new Date(row.validUntil).getTime() <= Date.now()) {
    if (typeof navigator !== "undefined" && navigator.onLine) {
      await recheckSaved();
      return openSaved2(chapterId);
    }
    return { ok: false, expired: true, error: "Connect to the internet once so we can check your access, then read it offline again." };
  }
  return decrypt(row);
}

async function openSaved2(chapterId: string): Promise<OpenResult> {
  const row = await tx<SavedChapter | undefined>("readonly", (s) => s.get(chapterId) as IDBRequest<SavedChapter | undefined>).catch(() => undefined);
  if (!row) return { ok: false, error: "You no longer have access to this book, so it was removed from this device." };
  if (new Date(row.validUntil).getTime() <= Date.now()) return { ok: false, expired: true, error: "Your access to this book has ended." };
  return decrypt(row);
}

async function decrypt(row: SavedChapter): Promise<OpenResult> {
  try {
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: new Uint8Array(row.iv) }, await importKey(row.keyB64), row.data);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { data, keyB64, iv, ...info } = row;
    return { ok: true, bytes: new Uint8Array(plain), row: info };
  } catch {
    return { ok: false, error: "This saved copy is damaged. Delete it and save it again." };
  }
}

/** Remember the page / bookmarks of a saved chapter on the phone. */
export async function saveOfflineState(chapterId: string, s: { lastPage: number; bookmarks: number[] }): Promise<void> {
  try {
    const row = await tx<SavedChapter | undefined>("readonly", (st) => st.get(chapterId) as IDBRequest<SavedChapter | undefined>);
    if (row) await tx("readwrite", (st) => st.put({ ...row, lastPage: s.lastPage, bookmarks: s.bookmarks }));
  } catch {
    /* ignore */
  }
}

/**
 * Load the offline page once in a hidden frame, so the app keeps it (and the reader)
 * ready for when there is no internet.
 */
export function warmOfflinePage(): void {
  if (typeof document === "undefined" || document.getElementById("offline-warm")) return;
  const f = document.createElement("iframe");
  f.id = "offline-warm";
  f.src = "/offline-books?warm=1";
  f.setAttribute("aria-hidden", "true");
  f.tabIndex = -1;
  f.style.cssText = "position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;border:0;left:-9999px";
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 20000);
}

/* ------------------------- highlights / notes offline ------------------------- */

async function getRow(chapterId: string): Promise<SavedChapter | undefined> {
  return tx<SavedChapter | undefined>("readonly", (s) => s.get(chapterId) as IDBRequest<SavedChapter | undefined>).catch(() => undefined);
}

async function putRow(row: SavedChapter): Promise<void> {
  await tx("readwrite", (s) => s.put(row)).catch(() => undefined);
}

const emptyPending = (): Pending => ({ creates: [], deletes: [], texts: {} });
const annUrl = (chapterId: string) => `/api/book-chapters/${chapterId}/annotations`;
const isLocal = (id: string) => id.startsWith("local-");

/**
 * Highlights and notes on a chapter saved on the phone. Online: saved on the server
 * right away (and copied on the phone). Offline: kept on the phone and sent later.
 */
export function offlineStore(chapterId: string): AnnStore {
  return {
    add: async (a: NewAnnotation) => {
      const row = await getRow(chapterId);
      if (!row) return null;
      if (navigator.onLine) {
        const r = await fetch(annUrl(chapterId), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(a) }).catch(() => null);
        const j = (await r?.json().catch(() => null)) as { ok?: boolean; item?: Annotation } | null;
        if (j?.ok && j.item) {
          await putRow({ ...row, annotations: [...row.annotations, j.item] });
          return j.item;
        }
        if (r) return null; // the server refused it (not a connection problem)
      }
      const item: Annotation = { id: `local-${crypto.randomUUID()}`, text: a.text ?? null, ...a, points: a.points ?? null } as Annotation;
      const pending = row.pending ?? emptyPending();
      await putRow({ ...row, annotations: [...row.annotations, item], pending: { ...pending, creates: [...pending.creates, item.id] } });
      return item;
    },
    remove: async (id: string) => {
      const row = await getRow(chapterId);
      if (!row) return;
      const pending = row.pending ?? emptyPending();
      const annotations = row.annotations.filter((x) => x.id !== id);
      if (isLocal(id)) {
        await putRow({ ...row, annotations, pending: { ...pending, creates: pending.creates.filter((x) => x !== id) } });
        return;
      }
      const ok = navigator.onLine && (await fetch(`${annUrl(chapterId)}?id=${id}`, { method: "DELETE" }).then((r) => r.ok).catch(() => false));
      const texts = { ...pending.texts };
      delete texts[id];
      await putRow({ ...row, annotations, pending: ok ? { ...pending, texts } : { ...pending, texts, deletes: [...pending.deletes, id] } });
    },
    setText: async (id: string, text: string | null) => {
      const row = await getRow(chapterId);
      if (!row) return false;
      const pending = row.pending ?? emptyPending();
      const annotations = row.annotations.map((x) => (x.id === id ? { ...x, text } : x));
      if (isLocal(id)) {
        await putRow({ ...row, annotations });
        return true;
      }
      const ok =
        navigator.onLine &&
        (await fetch(`${annUrl(chapterId)}?id=${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: text ?? "" }) })
          .then((r) => r.ok)
          .catch(() => false));
      await putRow({ ...row, annotations, pending: ok ? pending : { ...pending, texts: { ...pending.texts, [id]: text } } });
      return true;
    },
  };
}

/** Send what was added / changed / erased offline. Whatever fails stays for next time. */
export async function syncPending(chapterId: string): Promise<void> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return;
  const row = await getRow(chapterId);
  const p = row?.pending;
  if (!row || !p) return;
  const left = emptyPending();
  let annotations = [...row.annotations];
  for (const id of p.creates) {
    const a = annotations.find((x) => x.id === id);
    if (!a) continue;
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { id: _local, ...body } = a;
    const r = await fetch(annUrl(chapterId), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as { ok?: boolean; item?: Annotation } | null;
    if (j?.ok && j.item) annotations = annotations.map((x) => (x.id === id ? j.item! : x));
    else if (!r) left.creates.push(id);
    else annotations = annotations.filter((x) => x.id !== id); // refused by the server
  }
  for (const id of p.deletes) {
    const r = await fetch(`${annUrl(chapterId)}?id=${id}`, { method: "DELETE" }).catch(() => null);
    if (!r) left.deletes.push(id);
  }
  for (const [id, text] of Object.entries(p.texts)) {
    const r = await fetch(`${annUrl(chapterId)}?id=${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: text ?? "" }) }).catch(() => null);
    if (!r) left.texts[id] = text;
  }
  await putRow({ ...row, annotations, pending: left });
}
