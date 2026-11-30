import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Library } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { T } from "@/components/i18n/lang-provider";
import { BookCover } from "@/components/books/book-detail";
import { requireUser } from "@/lib/supabase/auth";
import { BOOK_KIND_LABEL, BOOK_PLAN_LABEL } from "@/lib/books";
import { bookPackBySlug, bookPackManual, ownedInPack, packAlreadyCovered } from "@/lib/book-packs";
import { adminDb } from "@/lib/manual-payments";
import { BuyPack } from "./buy-pack";

export const metadata: Metadata = { title: "Ebook pack — Bimaristan" };
export const dynamic = "force-dynamic";


export default async function EbookPackPage({ params }: { params: Promise<{ slug: string }> }) {
  const me = await requireUser();
  const { slug } = await params;
  const pack = await bookPackBySlug(slug);
  if (!pack || pack.books.length < 2 || pack.plans.length === 0) notFound();
  const [ownedIds, manual, open] = await Promise.all([
    ownedInPack(me.id, pack.books.map((b) => b.id)),
    pack.plans.some((p) => p.price > 0) ? bookPackManual(pack) : Promise.resolve(null),
    adminDb().from("manual_payments").select("id").eq("student_id", me.id).eq("book_pack_id", pack.id).in("status", ["awaiting_proof", "submitted"]).limit(1),
  ]);
  const owned = new Set(ownedIds);
  const openPaymentId = (((open.data ?? []) as { id: string }[])[0]?.id) ?? null;
  // "you have everything" only when even the longest option would add nothing
  const all = await packAlreadyCovered(me.id, pack, pack.plans[pack.plans.length - 1].plan);
  return (
    <DashboardShell title={pack.title} subtitle="Ebook pack">
      <div className="-mx-4 -my-7 min-h-[calc(100vh-55px)] bg-[#f7f1e6] px-4 py-8 text-[#2b2118] sm:-mx-6 sm:px-6 lg:-mx-[57px] lg:-my-10 lg:px-[57px] dark:bg-[#17130f] dark:text-[#f3e9d8]" data-testid="pack-page">
        <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[1fr_340px]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#7a3b1d] dark:text-[#e7c9a0]"><T>Ebook pack</T> · {pack.books.length} <T>books</T> · {pack.plans.map((p, i) => <span key={p.plan}>{i > 0 ? " / " : ""}<T>{BOOK_PLAN_LABEL[p.plan]}</T></span>)}</p>
            <h1 className="mt-1 font-serif text-3xl font-bold">{pack.title}</h1>
            {pack.description && <p className="mt-3 max-w-2xl whitespace-pre-line text-sm opacity-80">{pack.description}</p>}
            <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3" data-testid="pack-books">
              {pack.books.map((b) => (
                <Link key={b.id} href={`/dashboard/books/${b.slug}`} className="group flex flex-col" data-testid="pack-book">
                  <BookCover src={b.cover} title={b.title} author={b.author} className="w-full" />
                  <p className="mt-4 line-clamp-2 font-serif font-bold leading-snug group-hover:underline">{b.title}</p>
                  <p className="text-xs opacity-70">{b.author}</p>
                  <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide opacity-60">
                    <T>{BOOK_KIND_LABEL[b.kind]}</T>
                    {owned.has(b.id) && <> · <span className="text-emerald-700 dark:text-emerald-400" data-testid="pack-book-owned"><T>You have it</T></span></>}
                  </p>
                </Link>
              ))}
            </div>
          </div>
          <aside className="h-fit rounded-2xl border border-[#e2d5bd] bg-[#fffaf0] p-6 dark:border-white/10 dark:bg-white/5 lg:sticky lg:top-24">
            <div>
              {all ? (
                <Link href="/dashboard/books" className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white" data-testid="pack-owned">
                  <CheckCircle2 className="size-4" aria-hidden /> <T>You have every book: open my bookshelf</T>
                </Link>
              ) : (
                <>
                  {owned.size > 0 && (
                    <p className="mb-3 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300" data-testid="pack-some-owned">
                      <T>You already have</T> {owned.size} <T>of these books. The pack price stays the same; your access is never shortened.</T>
                    </p>
                  )}
                  <BuyPack packId={pack.id} plans={pack.plans} manual={manual?.methods ?? []} openPaymentId={openPaymentId} />
                </>
              )}
            </div>
            <Link href="/dashboard/explore?view=ebooks" className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold opacity-70 hover:opacity-100">
              <Library className="size-3.5" aria-hidden /> <T>All ebooks</T>
            </Link>
          </aside>
        </div>
      </div>
    </DashboardShell>
  );
}
