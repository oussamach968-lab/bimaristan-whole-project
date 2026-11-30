import type { Metadata } from "next";
import Link from "next/link";
import { BookOpenText, Plus } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { adminDb } from "@/lib/manual-payments";
import { BOOK_COLS, BOOK_KIND_LABEL, coverUrl, toCard, type BookRow } from "@/lib/books";

export const metadata: Metadata = { title: "My books — Bimaristan" };

const STATUS: Record<string, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "bg-black/5 text-qcm-muted dark:bg-white/10" },
  pending_review: { label: "Waiting for review", cls: "bg-amber-500/15 text-amber-700" },
  published: { label: "Published", cls: "bg-qcm-teal/15 text-qcm-teal" },
  archived: { label: "Archived", cls: "bg-black/5 text-qcm-muted dark:bg-white/10" },
};

export default async function InstructorBooksPage() {
  const me = await requireRole(["instructor", "admin", "super_admin"]);
  const db = adminDb();
  const { data } = await db.from("books").select(BOOK_COLS).eq("instructor_id", me.id).order("created_at", { ascending: false });
  const books = (data ?? []) as BookRow[];
  const ids = books.map((b) => b.id);
  const sold = new Map<string, number>();
  const chapters = new Map<string, number>();
  if (ids.length) {
    const [{ data: ps }, { data: ch }] = await Promise.all([
      db.from("book_purchases").select("book_id").in("book_id", ids).eq("status", "active"),
      db.from("book_chapters").select("book_id").in("book_id", ids),
    ]);
    for (const p of (ps ?? []) as { book_id: string }[]) sold.set(p.book_id, (sold.get(p.book_id) ?? 0) + 1);
    for (const c of (ch ?? []) as { book_id: string }[]) chapters.set(c.book_id, (chapters.get(c.book_id) ?? 0) + 1);
  }

  return (
    <DashboardShell title="My books" subtitle="Ebooks you sell on Bimaristan">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-qcm-muted dark:text-foreground/60">
          Sales are paid like your courses: same commission and the same payouts page.
        </p>
        <Link href="/dashboard/instructor/books/new" className="inline-flex items-center gap-2 rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-medium text-white hover:bg-qcm-blue/90" data-testid="new-book">
          <Plus className="size-4" /> New book
        </Link>
      </div>
      {books.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-qcm-line p-12 text-center dark:border-white/15">
          <BookOpenText className="mx-auto size-10 text-qcm-muted" aria-hidden />
          <p className="mt-4 font-medium text-foreground">No books yet</p>
          <p className="mt-1 text-sm text-qcm-muted dark:text-foreground/60">Create a book, add its cover and its chapters (PDF), then send it for review.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {books.map((b) => {
            const card = toCard(b, chapters.get(b.id) ?? 0);
            const st = STATUS[b.status] ?? STATUS.draft;
            const cover = coverUrl(b);
            return (
              <Link key={b.id} href={`/dashboard/instructor/books/${b.id}`} className="flex gap-4 rounded-xl border border-qcm-line bg-card p-4 transition-colors hover:border-qcm-blue dark:border-white/10" data-testid="my-book">
                <div className="relative aspect-[3/4] w-20 shrink-0 overflow-hidden rounded bg-amber-100 shadow">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {cover && <img src={cover} alt="" className="size-full object-cover" />}
                </div>
                <div className="min-w-0">
                  <span className={`rounded px-2 py-0.5 text-xs font-medium ${st.cls}`}>{st.label}</span>
                  <p className="mt-2 line-clamp-2 font-semibold text-foreground">{b.title}</p>
                  <p className="text-xs text-qcm-muted dark:text-foreground/60">{BOOK_KIND_LABEL[b.kind]} · {card.chapters} chapter{card.chapters === 1 ? "" : "s"}</p>
                  <p className="mt-1 text-xs text-qcm-muted dark:text-foreground/60">{sold.get(b.id) ?? 0} student{(sold.get(b.id) ?? 0) === 1 ? "" : "s"} · {card.free ? "Free" : `from ${card.fromPrice.toLocaleString("en-US")} DZD`}</p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </DashboardShell>
  );
}
