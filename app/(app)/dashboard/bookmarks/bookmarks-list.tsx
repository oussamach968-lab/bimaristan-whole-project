"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, ChevronDown, ChevronLeft, ChevronRight, Play, Trash2 } from "lucide-react";

import { T, useT } from "@/components/i18n/lang-provider";
import { sanitizeBasicHtml } from "@/lib/exam-format";
import type { BookmarksPage } from "@/lib/bookmarks";
import { setBookmark } from "./actions";

const card = "rounded-xl border border-qcm-line bg-card p-4 sm:p-5 dark:border-white/10";

function Item({ m, onRemoved }: { m: BookmarksPage["items"][number]; onRemoved: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const context = [m.moduleTitle, m.lessonTitle].filter(Boolean).join(" · ");
  return (
    <li className={card} data-testid="bookmark-item">
      {context && <p className="text-[11px] text-qcm-muted dark:text-muted-foreground">{context}</p>}
      <p className="mt-1 whitespace-pre-wrap break-words text-base font-medium text-foreground">{m.questionText || m.questionTextEn}</p>
      <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-qcm-teal"><T>Correct answer</T></p>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {m.correct.length ? m.correct.map((o, i) => (
          <span key={i} className="rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-sm dark:border-emerald-400/40 dark:bg-emerald-500/10">{o.text || o.textEn}</span>
        )) : <span className="text-sm text-qcm-muted">—</span>}
      </div>
      {open && (m.explanation || m.explanationEn) && (
        <div className="mt-3 rounded-lg bg-qcm-tintbg p-3 text-sm dark:bg-tint" dangerouslySetInnerHTML={{ __html: sanitizeBasicHtml(m.explanation || m.explanationEn || "") }} />
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-black/10 pt-3 dark:border-white/10">
        {(m.explanation || m.explanationEn) && (
          <button type="button" onClick={() => setOpen((o) => !o)} className="inline-flex items-center gap-1 rounded-lg border border-qcm-line px-2.5 py-1.5 text-xs font-semibold dark:border-white/15">
            <ChevronDown className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden /> {open ? <T>Hide explanation</T> : <T>Explanation</T>}
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const r = await setBookmark(m.questionId, false);
            setBusy(false);
            if (r.ok) onRemoved();
          }}
          className="ml-auto inline-flex items-center gap-1 rounded-lg border border-qcm-line px-2.5 py-1.5 text-xs font-semibold text-qcm-danger dark:border-white/15"
          data-testid="bookmark-remove"
        >
          <Trash2 className="size-3.5" aria-hidden /> <T>Remove</T>
        </button>
      </div>
    </li>
  );
}

export function BookmarksList({ data, moduleId, page }: { data: BookmarksPage; moduleId: string | null; page: number }) {
  const tUi = useT();
  const router = useRouter();
  const [gone, setGone] = useState<Set<string>>(new Set());
  const items = data.items.filter((i) => !gone.has(i.questionId));
  const pages = Math.max(1, Math.ceil(data.total / 30));
  const href = (p: number, mod: string | null) => {
    const q = new URLSearchParams();
    if (mod) q.set("module", mod);
    if (p > 1) q.set("page", String(p));
    const s = q.toString();
    return `/dashboard/bookmarks${s ? `?${s}` : ""}`;
  };
  const practice = `/dashboard/qcm/session?bookmarks=1&mode=basic${moduleId ? `&module_bm=${moduleId}` : ""}`;

  if (data.total === 0 && !moduleId) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-dashed border-qcm-line p-12 text-center dark:border-white/15" data-testid="bookmarks-empty">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-amber-400/15 text-amber-600"><Bookmark className="size-7" aria-hidden /></div>
        <h2 className="mt-5 text-xl font-semibold text-foreground"><T>No bookmarks yet</T></h2>
        <p className="mt-2 text-qcm-muted dark:text-foreground/70"><T>During a session, tap "Bookmark" (or press K on a computer) to keep a question here.</T></p>
        <Link href="/dashboard/qcm/new" className="mt-6 inline-block rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white"><T>Start a session</T></Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section className={`${card} flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <h2 className="text-lg font-semibold text-foreground"><span data-testid="bookmarks-total">{data.total - gone.size}</span> <T>saved questions</T></h2>
          <p className="text-sm text-qcm-muted dark:text-foreground/70"><T>Questions you bookmarked to review later.</T></p>
        </div>
        <Link href={practice} className="inline-flex items-center gap-2 rounded-lg bg-qcm-blue px-4 py-2.5 text-sm font-semibold text-white" data-testid="bookmarks-practice">
          <Play className="size-4" aria-hidden /> <T>Practise my bookmarks</T>
        </Link>
      </section>
      {data.modules.length > 1 && (
        <label className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-qcm-muted dark:text-muted-foreground"><T>Module</T></span>
          <select
            value={moduleId ?? ""}
            onChange={(e) => router.push(href(1, e.target.value || null))}
            className="h-10 min-w-[220px] rounded-lg border border-qcm-line bg-card px-3 text-sm dark:border-white/15"
            data-testid="bookmarks-module"
          >
            <option value="">{tUi("All modules")}</option>
            {data.modules.map((m) => (
              <option key={m.id} value={m.id}>{m.title} ({m.count})</option>
            ))}
          </select>
        </label>
      )}
      <ul className="space-y-3">
        {items.map((m) => (
          <Item key={m.questionId} m={m} onRemoved={() => setGone((g) => new Set(g).add(m.questionId))} />
        ))}
      </ul>
      {pages > 1 && (
        <nav className="flex items-center justify-between">
          {page > 1 ? <Link href={href(page - 1, moduleId)} className="inline-flex items-center gap-1 text-sm font-semibold text-qcm-blue"><ChevronLeft className="size-4" /> <T>Previous</T></Link> : <span />}
          <span className="text-sm text-qcm-muted"><T>Page </T>{page} <T>of </T>{pages}</span>
          {page < pages ? <Link href={href(page + 1, moduleId)} className="inline-flex items-center gap-1 text-sm font-semibold text-qcm-blue"><T>Next </T><ChevronRight className="size-4" /></Link> : <span />}
        </nav>
      )}
    </div>
  );
}
