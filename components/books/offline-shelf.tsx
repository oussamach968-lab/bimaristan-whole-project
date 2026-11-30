"use client";

import { useEffect, useMemo, useState } from "react";
import { BookOpen, Loader2, Trash2, WifiOff } from "lucide-react";

import { T } from "@/components/i18n/lang-provider";
import { PdfReader } from "@/components/dashboard/courses/pdf-reader";
import { listSaved, offlineStore, openSaved, recheckSaved, removeSaved, saveOfflineState, type SavedInfo } from "@/lib/offline-books";

/** The offline shelf: chapters saved on this phone, readable without internet. */
export function OfflineShelf() {
  const [rows, setRows] = useState<SavedInfo[] | null>(null);
  const [online, setOnline] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [reading, setReading] = useState<{ row: SavedInfo; bytes: Uint8Array } | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  const load = () => listSaved().then(setRows);

  useEffect(() => {
    const warm = new URLSearchParams(window.location.search).get("warm") === "1";
    if (warm) {
      // only loading the reader so the app keeps it for offline use
      void import("pdfjs-dist/legacy/build/pdf.mjs").catch(() => null);
      void import("pdfjs-dist/legacy/build/pdf.worker.min.mjs").catch(() => null);
      return;
    }
    setOnline(navigator.onLine);
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    void load().then(async () => {
      if (navigator.onLine) {
        const r = await recheckSaved();
        if (r.removed) setMsg(`${r.removed} chapter(s) removed: you no longer have access to them.`);
        void load();
      }
    });
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  const books = useMemo(() => {
    const m = new Map<string, { title: string; author: string; slug: string; chapters: SavedInfo[] }>();
    for (const r of rows ?? []) {
      const b = m.get(r.bookId) ?? { title: r.bookTitle, author: r.author, slug: r.bookSlug, chapters: [] };
      b.chapters.push(r);
      m.set(r.bookId, b);
    }
    return [...m.entries()];
  }, [rows]);

  async function read(r: SavedInfo) {
    setMsg(null);
    setOpening(r.chapterId);
    const o = await openSaved(r.chapterId);
    setOpening(null);
    if (!o.ok) {
      setMsg(o.error);
      void load();
      return;
    }
    setReading({ row: o.row, bytes: o.bytes });
  }

  return (
    <main className="min-h-screen bg-[#f7f1e6] px-4 py-8 text-[#2b2118] dark:bg-[#17130f] dark:text-[#f3e9d8]" data-testid="offline-shelf">
      <div className="mx-auto max-w-2xl">
        <h1 className="font-serif text-3xl font-bold"><T>My offline books</T></h1>
        <p className="mt-2 text-sm opacity-80">
          <T>Chapters saved on this device. They open here, inside Bimaristan, even without internet.</T>
        </p>
        {!online && (
          <p className="mt-4 flex items-center gap-2 rounded-lg bg-amber-200/70 px-3 py-2 text-sm font-medium text-amber-950" data-testid="offline-note">
            <WifiOff className="size-4" aria-hidden /> <T>You are offline.</T>
          </p>
        )}
        {msg && <p role="alert" className="mt-4 rounded-lg bg-white/70 px-3 py-2 text-sm text-red-800 dark:bg-white/10 dark:text-red-200" data-testid="offline-msg"><T>{msg}</T></p>}

        {rows === null ? (
          <p className="mt-10 flex items-center justify-center gap-2 text-sm opacity-70"><Loader2 className="size-4 animate-spin" aria-hidden /> <T>Loading…</T></p>
        ) : books.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-[#c9b89a] p-8 text-center text-sm opacity-80">
            <BookOpen className="mx-auto mb-3 size-8" aria-hidden />
            <T>No books saved yet. Open one of your books on your phone or in the Bimaristan app on your computer, and tap “Save offline”.</T>
          </div>
        ) : (
          <ul className="mt-6 flex flex-col gap-5">
            {books.map(([id, b]) => (
              <li key={id} className="rounded-2xl bg-white/80 p-4 shadow-sm dark:bg-white/5" data-testid="offline-book">
                <p className="font-serif text-lg font-bold">{b.title}</p>
                <p className="text-xs opacity-70">{b.author}</p>
                <ul className="mt-3 divide-y divide-[#e7dcc8] dark:divide-white/10">
                  {b.chapters.map((c) => {
                    const days = Math.max(0, Math.ceil((new Date(c.validUntil).getTime() - Date.now()) / 86_400_000));
                    return (
                      <li key={c.chapterId} className="flex items-center gap-2 py-2">
                        <button type="button" onClick={() => void read(c)} className="min-w-0 flex-1 text-left" data-testid="offline-read">
                          <span className="block truncate text-sm font-semibold">{c.chapterTitle}</span>
                          <span className="block text-[11px] opacity-60">
                            {days > 0 ? <><T>Readable offline for</T> {days} <T>day</T>{days === 1 ? "" : "s"}</> : <T>Connect once to check your access</T>}
                          </span>
                        </button>
                        {opening === c.chapterId && <Loader2 className="size-4 animate-spin" aria-hidden />}
                        <button
                          type="button"
                          aria-label="Remove from this device"
                          onClick={async () => {
                            await removeSaved(c.chapterId);
                            void load();
                          }}
                          className="rounded p-1.5 opacity-60 hover:text-red-700 hover:opacity-100"
                          data-testid="offline-remove"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        )}
        <a href="/offline-qcm" className="mt-6 block text-sm font-semibold underline" data-testid="to-offline-qcm"><T>Practise my offline MCQs</T></a>
        {online && (
          <a href="/dashboard/books" className="mt-8 inline-block text-sm font-semibold underline">
            <T>Back to my books</T>
          </a>
        )}
      </div>
      {reading && (
        <PdfReader
          doc={{ kind: "book", id: reading.row.chapterId }}
          name={`${reading.row.bookTitle} — ${reading.row.chapterTitle}`}
          watermark={reading.row.watermark}
          onClose={() => setReading(null)}
          offline={{
            bytes: reading.bytes,
            annotations: reading.row.annotations,
            lastPage: reading.row.lastPage,
            bookmarks: reading.row.bookmarks,
            onState: (s) => void saveOfflineState(reading.row.chapterId, s),
            store: offlineStore(reading.row.chapterId),
          }}
        />
      )}
    </main>
  );
}
