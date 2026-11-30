import type { Metadata } from "next";
import Link from "next/link";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { adminDb } from "@/lib/manual-payments";
import { BOOK_COLS, BOOK_KIND_LABEL, bookPlans, coverUrl, type BookRow } from "@/lib/books";
import { BookReviewButtons } from "./review-buttons";

export const metadata: Metadata = { title: "Ebooks — Bimaristan" };

const ORDER: Record<string, number> = { pending_review: 0, published: 1, draft: 2, archived: 3 };
const LABEL: Record<string, string> = { pending_review: "Waiting for review", published: "Published", draft: "Draft", archived: "Archived" };

export default async function AdminBooksPage() {
  await requireRole(["admin", "super_admin"]);
  const db = adminDb();
  const { data } = await db.from("books").select(BOOK_COLS).order("updated_at", { ascending: false });
  const books = ((data ?? []) as BookRow[]).sort((a, b) => (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9));
  const ids = books.map((b) => b.id);
  const counts = new Map<string, number>();
  const sold = new Map<string, number>();
  if (ids.length) {
    const [{ data: ch }, { data: ps }] = await Promise.all([
      db.from("book_chapters").select("book_id").in("book_id", ids),
      db.from("book_purchases").select("book_id").in("book_id", ids).eq("status", "active"),
    ]);
    for (const c of (ch ?? []) as { book_id: string }[]) counts.set(c.book_id, (counts.get(c.book_id) ?? 0) + 1);
    for (const p of (ps ?? []) as { book_id: string }[]) sold.set(p.book_id, (sold.get(p.book_id) ?? 0) + 1);
  }
  return (
    <DashboardShell title="Ebooks" subtitle="Review, publish, follow sales">
      <Link href="/dashboard/admin" className="mb-4 inline-block text-sm font-medium text-qcm-blue">← Admin</Link>
      {books.length === 0 ? (
        <p className="rounded-xl border border-dashed border-qcm-line p-10 text-center text-sm text-qcm-muted dark:border-white/15">No ebooks yet.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {books.map((b) => {
            const cover = coverUrl(b);
            const plans = bookPlans(b);
            return (
              <li key={b.id} className="flex flex-wrap items-center gap-4 rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10" data-testid="admin-book">
                <div className="relative aspect-[3/4] w-16 shrink-0 overflow-hidden rounded bg-amber-100 shadow">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {cover && <img src={cover} alt="" className="size-full object-cover" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-qcm-muted" data-testid="admin-book-status">{LABEL[b.status] ?? b.status}</p>
                  <Link href={`/dashboard/books/${b.slug}`} className="font-semibold text-foreground hover:text-qcm-blue">{b.title}</Link>
                  <p className="text-xs text-qcm-muted dark:text-foreground/60">
                    {b.author_name} · {BOOK_KIND_LABEL[b.kind]} · {b.study_year ?? "All years"} · {counts.get(b.id) ?? 0} chapters · {sold.get(b.id) ?? 0} students
                  </p>
                  <p className="text-xs text-qcm-muted dark:text-foreground/60">
                    {plans.length ? plans.map((p) => `${p.plan}: ${p.price.toLocaleString("en-US")} DZD`).join(" · ") : "Free"}
                  </p>
                </div>
                <BookReviewButtons bookId={b.id} status={b.status} />
              </li>
            );
          })}
        </ul>
      )}
    </DashboardShell>
  );
}
