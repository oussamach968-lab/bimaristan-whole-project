"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BookMarked, Check, ChevronDown, ChevronRight, Printer, Trash2, X, FolderOpen } from "lucide-react";

import { createCollection, deleteCollection, deleteNote } from "./actions";
import { RichText } from "@/components/shared/rich-text";
import { richToHtml } from "@/lib/rich-text";
import type { SessionGroup, CollectionRow, NoteRow } from "@/lib/notes-loader";

import { T, useT } from "@/components/i18n/lang-provider";
function fmt(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}



/* ── Single note card ── */
function NoteCard({ note, selected, onToggle, onDelete, pending }: {
  note: NoteRow; selected: boolean;
  onToggle: () => void; onDelete: () => void; pending: boolean;
}) {
  return (
    <div className={`group flex gap-3 rounded-xl border p-4 transition-colors ${selected ? "border-qcm-blue bg-qcm-blue/5 dark:border-qcm-blue/60" : "border-qcm-line bg-card dark:border-white/10"}`}>
      <button onClick={onToggle} className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border-2 transition-colors ${selected ? "border-qcm-blue bg-qcm-blue text-white" : "border-qcm-line dark:border-white/20"}`}>
        {selected && <Check className="size-3" />}
      </button>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-qcm-muted dark:text-foreground/60 line-clamp-1">{note.questionText}</p>
        <RichText value={note.body} className="mt-1 text-sm text-foreground" />
        <p className="mt-1 text-[10px] text-qcm-muted dark:text-muted-foreground"><T>{fmt(note.updatedAt)}</T></p>
      </div>
      <button onClick={onDelete} disabled={pending} className="no-print shrink-0 text-qcm-muted opacity-0 hover:text-destructive group-hover:opacity-100 disabled:opacity-30 dark:text-muted-foreground">
        <Trash2 className="size-4" />
      </button>
    </div>
  );
}

/* ── Session group ── */
function SessionSection({ group, selected, onToggle, onDelete, pending }: {
  group: SessionGroup; selected: Set<string>;
  onToggle: (id: string) => void; onDelete: (id: string) => void; pending: boolean;
}) {
  const [open, setOpen] = useState(true);
  const allSelected = group.notes.every((n) => selected.has(n.id));

  return (
    <div>
      <div className="flex w-full items-center gap-2 py-2">
        <button type="button" onClick={() => setOpen((p) => !p)} aria-expanded={open} className="flex min-w-0 items-center gap-2 text-left">
          {open ? <ChevronDown className="size-4 text-qcm-muted dark:text-muted-foreground" /> : <ChevronRight className="size-4 text-qcm-muted dark:text-muted-foreground" />}
          <span className="font-semibold text-foreground"><T>{group.sessionModuleTitle}</T></span>
          <span className="ml-1 rounded-full bg-qcm-blue/10 px-2 py-0.5 text-xs font-medium text-qcm-blue">{group.notes.length}</span>
        </button>
        <button
          type="button"
          onClick={() => group.notes.forEach((n) => onToggle(n.id))}
          className="ml-auto text-xs text-qcm-muted hover:text-qcm-blue dark:text-muted-foreground"
        >
          {allSelected ? <T>{"Deselect all"}</T> : <T>{"Select all"}</T>}
        </button>
      </div>
      {open && (
        <div className="ml-6 mt-2 flex flex-col gap-2">
          {group.notes.map((n) => (
            <NoteCard key={n.id} note={n} selected={selected.has(n.id)}
              onToggle={() => onToggle(n.id)} onDelete={() => onDelete(n.id)} pending={pending} />
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Main view ── */
export function NotesView({ groups, collections, allNotes }: {
  groups: SessionGroup[];
  collections: CollectionRow[];
  allNotes: NoteRow[];
}) {
  const tUi = useT();
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [colName, setColName] = useState("");
  const [tab, setTab] = useState<"notes" | "collections">("notes");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();


  function toggleNote(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function handleDelete(noteId: string) {
    startTransition(async () => {
      await deleteNote(noteId);
      setSelected((p) => { const n = new Set(p); n.delete(noteId); return n; });
      router.refresh();
    });
  }

  function handleDeleteCollection(colId: string) {
    if (!confirm("Delete this collection?")) return;
    startTransition(async () => { await deleteCollection(colId); router.refresh(); });
  }

  function saveCollection() {
    setError(null);
    startTransition(async () => {
      const res = await createCollection(colName, Array.from(selected));
      if (!res.ok) setError(res.error);
      else { setColName(""); setSelected(new Set()); setTab("collections"); router.refresh(); }
    });
  }

  function openPrintWindow(notes: NoteRow[], title: string) {
    if (!notes.length) return;
    const win = window.open("", "_blank", "width=800,height=600");
    if (!win) return;
    win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title>
    <style>
      body{font-family:serif;padding:32px;max-width:700px;margin:0 auto;}
      h1{font-size:1.5rem;margin-bottom:24px;color:#1e293b;}
      .note{margin-bottom:28px;page-break-inside:avoid;}
      .question{font-weight:600;font-size:0.95rem;margin-bottom:6px;color:#1e293b;}
      .body{border-left:3px solid #3b82f6;padding:8px 12px;color:#374151;background:#eff6ff;border-radius:0 6px 6px 0;}
      .meta{font-size:0.7rem;color:#94a3b8;margin-top:4px;}
      .body ul{list-style:disc;padding-left:22px;margin:4px 0;} .body ol{list-style:decimal;padding-left:22px;margin:4px 0;}
      .body span[style*="background-color"]{color:#111827;}
    </style></head><body>
    <h1>${title}</h1>
    ${notes.map((n, i) => `
      <div class="note">
        <p class="question">${i + 1}. ${n.questionText.replace(/</g,"&lt;")}</p>
        <div class="body">${richToHtml(n.body)}</div>
      </div>`).join("")}
    </body></html>`);
    win.document.close();
    win.focus();
    setTimeout(() => { win.print(); }, 300);
  }

  function printSelected() {
    const notes = allNotes.filter((n) => selected.has(n.id));
    openPrintWindow(notes, `My Notes — ${notes.length} selected`);
  }

  function printCollection(col: CollectionRow) {
    const notes = allNotes.filter((n) => col.noteIds.includes(n.id));
    openPrintWindow(notes, col.name);
  }

  const selectedNotes = allNotes.filter((n) => selected.has(n.id));

  if (allNotes.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-qcm-line p-10 text-center dark:border-white/15">
        <BookMarked className="mx-auto size-10 text-qcm-muted dark:text-muted-foreground" />
        <p className="mt-3 text-sm text-qcm-muted dark:text-muted-foreground"><T>No notes yet. While solving MCQs, click &ldquo;Add note&rdquo; on any question.</T></p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
      {/* Left — notes/collections tabs */}
      <div>
        <div className="flex gap-1 rounded-xl border border-qcm-line bg-black/[0.02] p-1 dark:border-white/10 dark:bg-white/5">
          {(["notes", "collections"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`flex-1 rounded-lg py-2 text-sm font-semibold capitalize transition-colors ${tab === t ? "bg-white text-foreground shadow-sm dark:bg-card" : "text-qcm-muted hover:text-foreground dark:text-muted-foreground"}`}>
              <T>{t === "notes" ? `My Notes (${allNotes.length})` : `Collections (${collections.length})`}</T>
            </button>
          ))}
        </div>

        {tab === "notes" && (
          <div className="mt-4 flex flex-col gap-4">
            {groups.map((g) => (
              <SessionSection key={g.sessionModuleId ?? "unsorted"} group={g}
                selected={selected} onToggle={toggleNote} onDelete={handleDelete} pending={pending} />
            ))}
          </div>
        )}

        {tab === "collections" && (
          <div className="mt-4 flex flex-col gap-3">
            {collections.length === 0 && (
              <p className="text-sm text-qcm-muted dark:text-muted-foreground"><T>No collections yet. Select notes on the left and save them as a collection.</T></p>
            )}
            {collections.map((col) => (
              <div key={col.id} className="flex items-center justify-between gap-4 rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10">
                <div>
                  <p className="font-semibold text-foreground"><T>{col.name}</T></p>
                  <p className="text-xs text-qcm-muted dark:text-muted-foreground">{col.noteIds.length} <T>note</T><T>{col.noteIds.length === 1 ? "" : "s"}</T> <T>· saved </T><T>{fmt(col.createdAt)}</T></p>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => printCollection(col)} className="inline-flex items-center gap-1.5 rounded-lg border border-qcm-line px-3 py-1.5 text-xs font-medium text-foreground hover:border-qcm-blue hover:text-qcm-blue dark:border-white/15">
                    <Printer className="size-3.5" /> <T>Print</T>
                  </button>
                  <button onClick={() => handleDeleteCollection(col.id)} disabled={pending} className="text-qcm-muted hover:text-destructive disabled:opacity-40 dark:text-muted-foreground">
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Right — selection panel */}
      <aside className="h-fit rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10 lg:sticky lg:top-6">
        <h2 className="font-semibold text-foreground"><T>Selected (</T>{selected.size})</h2>
        {selected.size === 0 ? (
          <p className="mt-2 text-xs text-qcm-muted dark:text-muted-foreground"><T>Tick notes on the left to select them.</T></p>
        ) : (
          <>
            <ul className="mt-3 max-h-48 overflow-y-auto space-y-1">
              {selectedNotes.map((n) => (
                <li key={n.id} className="flex items-start gap-2 text-xs">
                  <button onClick={() => toggleNote(n.id)} className="mt-0.5 shrink-0 text-qcm-muted hover:text-destructive dark:text-muted-foreground"><X className="size-3" /></button>
                  <span className="line-clamp-2 text-foreground">{n.questionText}</span>
                </li>
              ))}
            </ul>

            <div className="mt-4 border-t border-qcm-line pt-4 dark:border-white/10">
              <label className="block text-xs font-medium text-foreground"><T>Save as collection</T></label>
              <input
                value={colName}
                onChange={(e) => setColName(e.target.value)}
                placeholder={tUi("Collection name…")}
                className="mt-1.5 h-9 w-full rounded-lg border border-qcm-line bg-background px-3 text-sm dark:border-white/15"
              />
              {error && <p className="mt-1 text-xs text-destructive"><T>{error}</T></p>}
              <button onClick={saveCollection} disabled={pending || !colName.trim()}
                className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-qcm-blue py-2 text-xs font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60">
                <FolderOpen className="size-3.5" /> <T>Save collection</T>
              </button>
            </div>

            <button onClick={printSelected}
              className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-qcm-line py-2 text-xs font-semibold text-foreground hover:border-qcm-blue hover:text-qcm-blue dark:border-white/15">
              <Printer className="size-3.5" /> <T>Print selected</T>
            </button>

            <button onClick={() => setSelected(new Set())} className="mt-2 w-full text-center text-xs text-qcm-muted hover:text-foreground dark:text-muted-foreground">
              <T>Clear selection</T>
            </button>
          </>
        )}
      </aside>

    </div>
  );
}
