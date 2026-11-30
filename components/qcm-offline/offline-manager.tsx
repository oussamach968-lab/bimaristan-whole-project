"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronDown, CloudDownload, Loader2, Trash2, WifiOff } from "lucide-react";
import { OfflineInstallHint } from "@/components/pwa/offline-install-hint";

import { cn } from "@/lib/utils";
import { T } from "@/components/i18n/lang-provider";
import {
  downloadLessons,
  fetchCatalog,
  isPhone,
  listSavedLessons,
  offlineQcmSupported,
  recheckOfflineQcm,
  removeLesson,
  warmOfflineQcmPage,
  type CatalogUnit,
  type DownloadProgress,
  type SavedLesson,
} from "@/lib/offline-qcm";

type FlatLesson = { id: string; title: string; moduleId: string; moduleTitle: string; unitTitle: string; count: number };

/** Pick the MCQs to keep on the phone (one module, some lessons, or everything). */
export function OfflineQcmManager() {
  const [phone, setPhone] = useState<boolean | null>(null);
  const [units, setUnits] = useState<CatalogUnit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedLesson[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [openMod, setOpenMod] = useState<string | null>(null);
  const [busy, setBusy] = useState<DownloadProgress | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const reload = () => listSavedLessons().then(setSaved);

  useEffect(() => {
    setPhone(isPhone() && offlineQcmSupported());
    void (async () => {
      await recheckOfflineQcm().catch(() => null);
      await reload();
      const c = await fetchCatalog();
      if (c.ok) setUnits(c.units);
      else setError(c.error);
    })();
  }, []);

  const lessons = useMemo<FlatLesson[]>(
    () => (units ?? []).flatMap((u) => u.specialties.flatMap((m) => m.lessons.map((l) => ({ id: l.id, title: l.title, moduleId: m.id, moduleTitle: m.title, unitTitle: u.title, count: l.questionCount })))),
    [units]
  );
  const savedIds = useMemo(() => new Set(saved.map((s) => s.lessonId)), [saved]);
  const savedQuestions = saved.reduce((n, s) => n + s.count, 0);
  const savedBytes = saved.reduce((n, s) => n + s.bytes, 0);
  const savedSize = savedBytes >= 1024 * 1024 ? `${(savedBytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(savedBytes / 1024))} KB`;

  async function download(list: FlatLesson[]) {
    if (!list.length) return;
    setMsg(null);
    const r = await downloadLessons(
      list.map((l) => ({ id: l.id, title: l.title, moduleTitle: l.moduleTitle, unitTitle: l.unitTitle })),
      (p) => setBusy(p)
    );
    setBusy(null);
    setPicked(new Set());
    await reload();
    if (r.ok) {
      setMsg({ ok: true, text: `${r.saved} lesson(s) saved on this device.` });
      warmOfflineQcmPage();
    } else setMsg({ ok: false, text: r.error });
  }

  const toggle = (ids: string[], on: boolean) =>
    setPicked((p) => {
      const n = new Set(p);
      for (const id of ids) (on ? n.add(id) : n.delete(id));
      return n;
    });

  if (phone === false) {
    return (
      <div className="mx-auto max-w-md" data-testid="offline-qcm-desktop">
        <OfflineInstallHint what="mcqs" />
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6" data-testid="offline-qcm-manager">
      <section className="rounded-2xl border border-qcm-line bg-card p-5 dark:border-white/10">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-lg font-semibold text-foreground"><T>Offline MCQs</T></h1>
            <p className="mt-1 text-sm text-qcm-muted dark:text-foreground/70">
              <T>Download MCQs to practise without internet. Offline answers are practice only: they don't count in your stats or the leaderboard.</T>
            </p>
          </div>
          <Link href="/offline-qcm" className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-qcm-blue px-4 py-2 text-sm font-semibold text-white" data-testid="go-practice">
            <WifiOff className="size-4" aria-hidden /> <T>Practise offline</T>
          </Link>
        </div>
        <p className="mt-3 text-xs text-qcm-muted dark:text-foreground/60" data-testid="saved-summary">
          {saved.length ? (
            <>
              {savedQuestions} <T>questions saved</T> · {savedSize} · <T>kept inside the app, checked again every 3 days</T>
            </>
          ) : (
            <T>Nothing saved on this device yet.</T>
          )}
        </p>
      </section>

      {error ? (
        <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200" data-testid="offline-qcm-error">
          <T>{error}</T>{" "}
          {/subscription/i.test(error) && <Link href="/dashboard/subscribe" className="font-semibold underline"><T>See the plans</T></Link>}
        </p>
      ) : !units ? (
        <p className="flex items-center justify-center gap-2 py-10 text-sm text-qcm-muted"><Loader2 className="size-4 animate-spin" aria-hidden /> <T>Loading…</T></p>
      ) : (
        <section className="rounded-2xl border border-qcm-line bg-card p-5 dark:border-white/10">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-foreground"><T>Choose what to download</T></p>
            <button
              type="button"
              disabled={!!busy || lessons.every((l) => savedIds.has(l.id))}
              onClick={() => void download(lessons.filter((l) => !savedIds.has(l.id)))}
              className="inline-flex items-center gap-2 rounded-lg border border-qcm-blue px-3 py-1.5 text-sm font-semibold text-qcm-blue disabled:opacity-50"
              data-testid="download-all"
            >
              <CloudDownload className="size-4" aria-hidden /> <T>Download everything</T>
            </button>
          </div>
          <ul className="mt-4 divide-y divide-qcm-line dark:divide-white/10">
            {(units ?? []).flatMap((u) =>
              u.specialties.map((m) => {
                const ids = m.lessons.map((l) => l.id);
                const allSaved = ids.every((id) => savedIds.has(id));
                const somePicked = ids.some((id) => picked.has(id));
                const allPicked = ids.every((id) => picked.has(id) || savedIds.has(id));
                return (
                  <li key={m.id} className="py-2" data-testid="offline-module">
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        aria-label={m.title}
                        disabled={allSaved}
                        checked={allSaved || (allPicked && somePicked)}
                        onChange={(e) => toggle(ids.filter((id) => !savedIds.has(id)), e.target.checked)}
                        className="size-5"
                        data-testid="module-check"
                      />
                      <button type="button" onClick={() => setOpenMod(openMod === m.id ? null : m.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-foreground">{m.title}</span>
                          <span className="block text-xs text-qcm-muted">{u.title} · {m.questionCount} <T>questions</T></span>
                        </span>
                        {allSaved && <CheckCircle2 className="size-4 shrink-0 text-qcm-teal" aria-label="Saved" />}
                        <ChevronDown className={cn("size-4 shrink-0 text-qcm-muted transition-transform", openMod === m.id && "rotate-180")} aria-hidden />
                      </button>
                    </div>
                    {openMod === m.id && (
                      <ul className="mt-2 flex flex-col gap-1 pl-8">
                        {m.lessons.map((l) => (
                          <li key={l.id} className="flex items-center gap-3 text-sm" data-testid="offline-lesson">
                            <input
                              type="checkbox"
                              aria-label={l.title}
                              disabled={savedIds.has(l.id)}
                              checked={savedIds.has(l.id) || picked.has(l.id)}
                              onChange={(e) => toggle([l.id], e.target.checked)}
                              className="size-4"
                              data-testid="lesson-check"
                            />
                            <span className="min-w-0 flex-1 truncate text-foreground">{l.title}</span>
                            <span className="text-xs text-qcm-muted">{l.questionCount}</span>
                            {savedIds.has(l.id) && (
                              <button type="button" aria-label="Remove from this device" onClick={async () => { await removeLesson(l.id); void reload(); }} className="rounded p-1 text-qcm-muted hover:text-red-600" data-testid="lesson-remove">
                                <Trash2 className="size-3.5" />
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })
            )}
          </ul>
          <button
            type="button"
            disabled={!!busy || picked.size === 0}
            onClick={() => void download(lessons.filter((l) => picked.has(l.id)))}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-qcm-blue px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
            data-testid="download-selected"
          >
            <CloudDownload className="size-4" aria-hidden /> <T>Download the selection</T> {picked.size ? `(${picked.size})` : ""}
          </button>
          {busy && (
            <div className="mt-3" data-testid="download-progress">
              <div className="h-2 overflow-hidden rounded-full bg-qcm-line dark:bg-white/10">
                <div className="h-full bg-qcm-blue transition-all" style={{ width: `${Math.round((100 * busy.done) / Math.max(1, busy.total))}%` }} />
              </div>
              <p className="mt-1 text-xs text-qcm-muted"><T>Downloading…</T> {busy.done}/{busy.total}</p>
            </div>
          )}
          {msg && <p role={msg.ok ? "status" : "alert"} className={cn("mt-3 text-sm", msg.ok ? "text-qcm-teal" : "text-red-700 dark:text-red-300")} data-testid="offline-qcm-msg"><T>{msg.text}</T></p>}
        </section>
      )}
    </div>
  );
}
