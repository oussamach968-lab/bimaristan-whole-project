"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Check, Eye, FileText, Pencil, Trash2, Upload, X } from "lucide-react";

import { resumableUpload, type UploadProgress } from "@/lib/resumable-upload";
import { UploadProgressBar } from "@/components/shared/upload-progress";
import { prettySize } from "@/lib/lesson-format";
import { PdfReader } from "@/components/dashboard/courses/pdf-reader";
import { deleteChapter, finishChapterUpload, moveChapter, renameChapter, setChapterPreview, startChapterUpload } from "./actions";

export type EditorChapter = { id: string; title: string; sizeBytes: number | null; isFreePreview: boolean };

/** The book's chapters: upload several PDFs at once (one chapter each), rename, order, free preview. */
export function ChaptersManager({ bookId, chapters, maxMb }: { bookId: string; chapters: EditorChapter[]; maxMb: number }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [open, setOpen] = useState<EditorChapter | null>(null);
  const [freeNow, setFreeNow] = useState<Record<string, boolean>>({});
  const [pending, start] = useTransition();
  const [up, setUp] = useState<{ name: string; progress: UploadProgress | null; index: number; count: number } | null>(null);

  async function upload(list: FileList | null) {
    if (!list || list.length === 0) return;
    setMsg(null);
    let added = 0;
    // in the order of their names, so "01 …", "02 …" end up in order
    const files = Array.from(list).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!/\.pdf$/i.test(file.name) || (file.type && file.type !== "application/pdf")) {
        setMsg({ ok: false, text: `"${file.name}" is not a PDF. Only PDF files can be added.` });
        continue;
      }
      if (file.size > maxMb * 1024 * 1024) {
        setMsg({ ok: false, text: `"${file.name}" is bigger than ${maxMb} MB. Compress it first.` });
        continue;
      }
      setBusy(`Uploading ${file.name}…`);
      const s = await startChapterUpload(bookId, file.name, file.size);
      if (!s.ok) {
        setMsg({ ok: false, text: s.error });
        continue;
      }
      setUp({ name: file.name, progress: null, index: i + 1, count: files.length });
      const up = await resumableUpload({
        bucket: "book-files",
        path: s.path,
        token: s.token,
        file,
        contentType: "application/pdf",
        onProgress: (progress) => setUp({ name: file.name, progress, index: i + 1, count: files.length }),
      });
      if (!up.ok) {
        setMsg({ ok: false, text: `"${file.name}": ${up.error}` });
        continue;
      }
      const f = await finishChapterUpload(bookId, up.path, file.name, file.size);
      if (!f.ok) setMsg({ ok: false, text: f.error });
      else added += 1;
    }
    setBusy(null);
    setUp(null);
    if (input.current) input.current.value = "";
    if (added) {
      setMsg((m) => (m && !m.ok ? m : { ok: true, text: added === 1 ? "Chapter added." : `${added} chapters added.` }));
      router.refresh();
    }
  }

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setMsg(null);
      const r = await fn();
      if (!r.ok) setMsg({ ok: false, text: r.error ?? "Something went wrong." });
      router.refresh();
    });

  return (
    <section className="rounded-xl border border-qcm-line bg-card p-6 dark:border-white/10" data-testid="chapters">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <FileText className="size-4 text-qcm-blue" aria-hidden /> Chapters ({chapters.length})
          </p>
          <p className="mt-1 text-xs text-qcm-muted dark:text-muted-foreground">
            One PDF per chapter (or the whole book as one PDF). You can pick several files at once. Up to {maxMb} MB each.
          </p>
        </div>
        <input ref={input} type="file" accept="application/pdf,.pdf" multiple className="hidden" data-testid="chapter-input" onChange={(e) => void upload(e.target.files)} />
        <button type="button" disabled={!!busy} onClick={() => input.current?.click()} className="inline-flex items-center gap-2 rounded-lg bg-qcm-blue px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" data-testid="chapter-add">
          <Upload className="size-4" aria-hidden /> {busy ? "Uploading…" : "Add PDF chapters"}
        </button>
      </div>
      {busy && !up && <p className="mt-3 text-sm text-qcm-muted dark:text-muted-foreground">{busy}</p>}
      {up && <UploadProgressBar name={up.name} progress={up.progress} index={up.index} count={up.count} />}
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`mt-3 text-sm ${msg.ok ? "text-qcm-teal" : "text-red-700 dark:text-red-300"}`} data-testid="chapters-msg">
          {msg.text}
        </p>
      )}

      {chapters.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-qcm-line p-6 text-center text-sm text-qcm-muted dark:border-white/15">No chapters yet.</p>
      ) : (
        <ol className="mt-4 divide-y divide-qcm-line rounded-lg border border-qcm-line dark:divide-white/10 dark:border-white/10">
          {chapters.map((c, i) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 p-3" data-testid="chapter-row">
              <span className="w-6 text-center text-xs font-bold text-qcm-muted">{i + 1}</span>
              {editing === c.id ? (
                <form
                  className="flex min-w-0 flex-1 items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setEditing(null);
                    run(() => renameChapter(c.id, title));
                  }}
                >
                  <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} className="h-9 min-w-0 flex-1 rounded-md border border-qcm-line bg-card px-2 text-sm dark:border-white/15" data-testid="chapter-title-input" />
                  <button type="submit" aria-label="Save" className="rounded-md p-1.5 text-qcm-teal"><Check className="size-4" /></button>
                  <button type="button" aria-label="Cancel" onClick={() => setEditing(null)} className="rounded-md p-1.5"><X className="size-4" /></button>
                </form>
              ) : (
                <p className="min-w-0 flex-1 truncate text-sm font-medium text-foreground" data-testid="chapter-title">
                  {c.title} <span className="text-xs font-normal text-qcm-muted">{c.sizeBytes ? `· ${prettySize(c.sizeBytes)}` : ""}</span>
                </p>
              )}
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                <input type="checkbox" checked={freeNow[c.id] ?? c.isFreePreview} onChange={(e) => { const v = e.target.checked; setFreeNow((f) => ({ ...f, [c.id]: v })); run(() => setChapterPreview(c.id, v)); }} data-testid="chapter-free" />
                Free preview
              </label>
              <button type="button" aria-label="Read" title="Read" onClick={() => setOpen(c)} className="rounded-md p-1.5 hover:bg-black/5 dark:hover:bg-white/10"><Eye className="size-4" /></button>
              <button type="button" aria-label="Rename" title="Rename" onClick={() => { setEditing(c.id); setTitle(c.title); }} className="rounded-md p-1.5 hover:bg-black/5 dark:hover:bg-white/10" data-testid="chapter-rename"><Pencil className="size-4" /></button>
              <button type="button" aria-label="Move up" disabled={i === 0 || pending} onClick={() => run(() => moveChapter(c.id, -1))} className="rounded-md p-1.5 hover:bg-black/5 disabled:opacity-30 dark:hover:bg-white/10" data-testid="chapter-up"><ArrowUp className="size-4" /></button>
              <button type="button" aria-label="Move down" disabled={i === chapters.length - 1 || pending} onClick={() => run(() => moveChapter(c.id, 1))} className="rounded-md p-1.5 hover:bg-black/5 disabled:opacity-30 dark:hover:bg-white/10"><ArrowDown className="size-4" /></button>
              <button
                type="button"
                aria-label="Delete"
                disabled={pending}
                onClick={() => {
                  if (window.confirm(`Delete the chapter "${c.title}"? Students' notes on it are deleted too.`)) run(() => deleteChapter(c.id));
                }}
                className="rounded-md p-1.5 text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-500/10"
                data-testid="chapter-delete"
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ol>
      )}
      {open && <PdfReader doc={{ kind: "book", id: open.id }} name={open.title} watermark={null} onClose={() => setOpen(null)} />}
    </section>
  );
}
