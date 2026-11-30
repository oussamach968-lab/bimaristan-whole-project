import type { Metadata } from "next";
import Link from "next/link";
import { BookOpenText, Compass } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { T } from "@/components/i18n/lang-provider";
import { BookCover } from "@/components/books/book-detail";
import { OfflineLink } from "@/components/books/offline-link";
import { requireUser } from "@/lib/supabase/auth";
import { BOOK_KIND_LABEL, myBooks } from "@/lib/books";

export const metadata: Metadata = { title: "My books — Bimaristan" };

/** The student's bookshelf. */
export default async function MyBooksPage() {
  const me = await requireUser();
  const books = await myBooks(me.id);
  return (
    <DashboardShell title="My Books" subtitle="Your ebooks">
      <div className="-mx-4 -my-7 min-h-[calc(100vh-55px)] bg-[#f7f1e6] px-4 py-8 text-[#2b2118] sm:-mx-6 sm:px-6 lg:-mx-[57px] lg:-my-10 lg:px-[57px] dark:bg-[#17130f] dark:text-[#f3e9d8]" data-testid="my-books">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="font-serif text-3xl font-bold"><T>My bookshelf</T></h1>
              <p className="mt-1 text-sm opacity-75"><T>Read your books inside Bimaristan, with your highlights and notes.</T></p>
            </div>
            <OfflineLink />
          </div>
          {books.length === 0 ? (
            <div className="mt-10 rounded-2xl border border-dashed border-[#c9b89a] p-10 text-center">
              <BookOpenText className="mx-auto size-10 opacity-60" aria-hidden />
              <p className="mt-3 font-serif text-xl font-bold"><T>No books yet</T></p>
              <p className="mt-1 text-sm opacity-75"><T>Find summaries, reorganizations and MCQ books in Explore.</T></p>
              <Link href="/dashboard/explore?view=ebooks" className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#7a3b1d] px-5 py-2 text-sm font-semibold text-[#f6e7c8]">
                <Compass className="size-4" aria-hidden /> <T>Browse ebooks</T>
              </Link>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-10 border-b-[14px] border-[#c8a97a] pb-6 sm:grid-cols-3 lg:grid-cols-5 dark:border-[#4a3725]">
              {books.map((b) => (
                <Link key={b.id} href={`/dashboard/books/${b.slug}`} className="group flex flex-col" data-testid="shelf-book">
                  <BookCover src={b.cover} title={b.title} author={b.author} className="w-full" />
                  <p className="mt-4 line-clamp-2 font-serif font-bold leading-snug group-hover:underline">{b.title}</p>
                  <p className="text-xs opacity-70">{b.author}</p>
                  <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide opacity-60">
                    <T>{BOOK_KIND_LABEL[b.kind]}</T>
                    {b.expired ? <> · <span className="text-red-700"><T>Access ended</T></span></> : null}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
