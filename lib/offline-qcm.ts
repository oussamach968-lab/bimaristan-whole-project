"use client";

import { offlineAllowedHere } from "@/lib/offline-device";

/**
 * Offline MCQs, kept on the phone (inside the app's private storage, encrypted, never a
 * file in the phone's Downloads). Practice only: answers given offline are not sent.
 * The phone must reach the server at least every 3 days (or before the subscription ends):
 * if the subscription is gone, everything is deleted; lessons no longer covered are removed.
 */

export type OQOption = { id: string; text: string; textEn: string | null; isCorrect: boolean };
export type OQuestion = {
  id: string;
  lessonId: string;
  prompt: string;
  promptEn: string | null;
  explanation: string | null;
  explanationEn: string | null;
  difficulty: string | null;
  imageUrl: string | null;
  examYear: string | null;
  sessionType: string | null;
  options: OQOption[];
};

export type CatalogLesson = { id: string; title: string; questionCount: number };
export type CatalogModule = { id: string; title: string; questionCount: number; lessons: CatalogLesson[] };
export type CatalogUnit = { id: string; title: string; studyYear: number | null; specialties: CatalogModule[] };

export type SavedLesson = {
  lessonId: string;
  lessonTitle: string;
  moduleTitle: string;
  unitTitle: string;
  count: number;
  bytes: number;
  savedAt: string;
};
type LessonRow = SavedLesson & { iv: number[]; data: ArrayBuffer };
type Meta = { key: "access"; keyB64: string; validUntil: string; checkedAt: string };

const DB = "bimaristan-offline-qcm";

export function offlineQcmSupported(): boolean {
  return typeof window !== "undefined" && "indexedDB" in window && !!window.crypto?.subtle;
}

/** Offered on phones / tablets, and in the installed app on a computer. */
export function isPhone(): boolean {
  return offlineAllowedHere();
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("lessons")) db.createObjectStore("lessons", { keyPath: "lessonId" });
      if (!db.objectStoreNames.contains("images")) db.createObjectStore("images", { keyPath: "url" });
      if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta", { keyPath: "key" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(store, mode);
    const r = fn(t.objectStore(store));
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    t.oncomplete = () => db.close();
  });
}

const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function meta(): Promise<Meta | undefined> {
  return run<Meta | undefined>("meta", "readonly", (s) => s.get("access") as IDBRequest<Meta | undefined>).catch(() => undefined);
}

async function keyFor(m: Meta) {
  return crypto.subtle.importKey("raw", fromB64(m.keyB64), "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function ensureMeta(validUntil: string): Promise<Meta> {
  const old = await meta();
  const m: Meta = { key: "access", keyB64: old?.keyB64 ?? toB64(crypto.getRandomValues(new Uint8Array(32))), validUntil, checkedAt: new Date().toISOString() };
  await run("meta", "readwrite", (s) => s.put(m));
  return m;
}

/** Everything the student may download (needs internet). */
export async function fetchCatalog(): Promise<{ ok: true; units: CatalogUnit[]; validUntil: string } | { ok: false; error: string; revoked?: boolean }> {
  const r = await fetch("/api/qcm/offline", { cache: "no-store" }).catch(() => null);
  if (!r) return { ok: false, error: "You need an internet connection." };
  const j = (await r.json().catch(() => null)) as { ok?: boolean; units?: CatalogUnit[]; validUntil?: string; error?: string } | null;
  if (!r.ok || !j?.ok) return { ok: false, error: j?.error ?? "Could not load your MCQs.", revoked: r.status === 403 };
  return { ok: true, units: j.units ?? [], validUntil: j.validUntil ?? new Date().toISOString() };
}

/** Pictures used by a question (its image + any picture inside the explanation). */
function imagesOf(q: OQuestion): string[] {
  const out: string[] = [];
  if (q.imageUrl) out.push(q.imageUrl);
  for (const html of [q.explanation, q.explanationEn]) {
    if (!html) continue;
    for (const m of html.matchAll(/<img[^>]+src="([^"]+)"/gi)) out.push(m[1]);
  }
  return out.filter((u) => /^https?:\/\//.test(u) || u.startsWith("/"));
}

export type DownloadProgress = { done: number; total: number; label: string };

/** Download these lessons (the questions and their pictures). */
export async function downloadLessons(
  lessons: { id: string; title: string; moduleTitle: string; unitTitle: string }[],
  onProgress?: (p: DownloadProgress) => void
): Promise<{ ok: true; saved: number } | { ok: false; error: string }> {
  if (!offlineQcmSupported()) return { ok: false, error: "This browser can't keep MCQs offline." };
  let saved = 0;
  const total = lessons.length;
  for (let i = 0; i < lessons.length; i += 10) {
    const part = lessons.slice(i, i + 10);
    onProgress?.({ done: i, total, label: part[0]?.moduleTitle ?? "" });
    const r = await fetch("/api/qcm/offline", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lessonIds: part.map((l) => l.id) }) }).catch(() => null);
    if (!r) return { ok: false, error: "The download stopped: check your connection and try again." };
    const j = (await r.json().catch(() => null)) as { ok?: boolean; questions?: OQuestion[]; validUntil?: string; error?: string } | null;
    if (!r.ok || !j?.ok) return { ok: false, error: j?.error ?? "Could not download these MCQs." };
    const m = await ensureMeta(j.validUntil ?? new Date().toISOString());
    const key = await keyFor(m);
    for (const l of part) {
      const qs = (j.questions ?? []).filter((q) => q.lessonId === l.id);
      for (const url of qs.flatMap(imagesOf)) await savePicture(url);
      const plain = new TextEncoder().encode(JSON.stringify(qs));
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain);
      const row: LessonRow = { lessonId: l.id, lessonTitle: l.title, moduleTitle: l.moduleTitle, unitTitle: l.unitTitle, count: qs.length, bytes: plain.length, savedAt: new Date().toISOString(), iv: Array.from(iv), data };
      try {
        await run("lessons", "readwrite", (s) => s.put(row));
      } catch {
        return { ok: false, error: "Not enough space on this device." };
      }
      saved++;
    }
  }
  onProgress?.({ done: total, total, label: "" });
  return { ok: true, saved };
}

async function savePicture(url: string): Promise<void> {
  const have = await run("images", "readonly", (s) => s.count(url)).catch(() => 0);
  if (have) return;
  const r = await fetch(url, { cache: "force-cache" }).catch(() => null);
  if (!r || !r.ok) return;
  const blob = await r.blob();
  if (blob.size > 6 * 1024 * 1024) return;
  await run("images", "readwrite", (s) => s.put({ url, blob })).catch(() => undefined);
}

export async function listSavedLessons(): Promise<SavedLesson[]> {
  if (!offlineQcmSupported()) return [];
  try {
    const rows = await run<LessonRow[]>("lessons", "readonly", (s) => s.getAll() as IDBRequest<LessonRow[]>);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    return rows.map(({ iv, data, ...info }) => info);
  } catch {
    return [];
  }
}

export async function removeLesson(lessonId: string): Promise<void> {
  await run("lessons", "readwrite", (s) => s.delete(lessonId)).catch(() => undefined);
}

/** Delete everything (subscription ended). */
export async function wipeOfflineQcm(): Promise<void> {
  for (const st of ["lessons", "images", "meta"]) await run(st, "readwrite", (s) => s.clear()).catch(() => undefined);
}

/** Until when the saved MCQs can be used without internet. */
export async function offlineValidUntil(): Promise<string | null> {
  return (await meta())?.validUntil ?? null;
}

/** Online: check the subscription again; remove what is no longer covered. */
export async function recheckOfflineQcm(): Promise<{ removed: number; wiped: boolean }> {
  if (!offlineQcmSupported() || !navigator.onLine) return { removed: 0, wiped: false };
  const saved = await listSavedLessons();
  if (!saved.length) return { removed: 0, wiped: false };
  const c = await fetchCatalog();
  if (!c.ok) {
    if (c.revoked) {
      await wipeOfflineQcm();
      return { removed: saved.length, wiped: true };
    }
    return { removed: 0, wiped: false };
  }
  const allowed = new Set(c.units.flatMap((u) => u.specialties.flatMap((s) => s.lessons.map((l) => l.id))));
  let removed = 0;
  for (const l of saved) {
    if (!allowed.has(l.lessonId)) {
      await removeLesson(l.lessonId);
      removed++;
    }
  }
  await ensureMeta(c.validUntil);
  return { removed, wiped: false };
}

export type LoadResult = { ok: true; questions: OQuestion[] } | { ok: false; error: string; expired?: boolean };

/** Unlock the questions of these lessons (only before the offline time runs out). */
export async function loadOfflineQuestions(lessonIds: string[]): Promise<LoadResult> {
  const m = await meta();
  if (!m) return { ok: false, error: "No MCQs are saved on this device." };
  if (new Date(m.validUntil).getTime() <= Date.now()) {
    if (navigator.onLine) {
      await recheckOfflineQcm();
      const m2 = await meta();
      if (!m2 || new Date(m2.validUntil).getTime() <= Date.now()) return { ok: false, expired: true, error: "Your subscription has ended, so the offline MCQs were removed." };
    } else {
      return { ok: false, expired: true, error: "Connect to the internet once so we can check your subscription, then practise offline again." };
    }
  }
  const key = await keyFor((await meta())!);
  const out: OQuestion[] = [];
  for (const id of lessonIds) {
    const row = await run<LessonRow | undefined>("lessons", "readonly", (s) => s.get(id) as IDBRequest<LessonRow | undefined>).catch(() => undefined);
    if (!row) continue;
    try {
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: new Uint8Array(row.iv) }, key, row.data);
      out.push(...(JSON.parse(new TextDecoder().decode(plain)) as OQuestion[]));
    } catch {
      /* damaged lesson: skip it */
    }
  }
  return { ok: true, questions: out };
}

/** A saved picture as a local link (or the original link when it isn't saved). */
export async function pictureUrl(url: string): Promise<string> {
  const row = await run<{ url: string; blob: Blob } | undefined>("images", "readonly", (s) => s.get(url) as IDBRequest<{ url: string; blob: Blob } | undefined>).catch(() => undefined);
  return row ? URL.createObjectURL(row.blob) : url;
}

/** Load the offline page once in a hidden frame, so the app keeps it ready for no-internet use. */
export function warmOfflineQcmPage(): void {
  if (typeof document === "undefined" || document.getElementById("offline-qcm-warm")) return;
  const f = document.createElement("iframe");
  f.id = "offline-qcm-warm";
  f.src = "/offline-qcm?warm=1";
  f.setAttribute("aria-hidden", "true");
  f.tabIndex = -1;
  f.style.cssText = "position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;border:0;left:-9999px";
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 20000);
}
